// The Destroyer: design options for the naval war (a colony-built escort that hunts cargo ships and Ferries and shells
// the shore). Top-down like the other ships (b/ship.js): orthographic straight down, facing +x, no water or ground.
//   ?v=a   "Shard": a sleek faceted hull, a wave-piercing bow, one angular deckhouse with its sensors built in,
//          a low faceted gun house with one long barrel, a faceted laser box aft.
//   ?v=b   "Workhorse": a rugged utility hull in the cargo fleet's weathered steel and white house (it reads as kin
//          to the Container Ship), an open-backed box gun shield with a muzzle brake, a laser on a pedestal yoke.
//   ?v=c   "Rampart": a broad armoured hull with belt plates, a low casemate citadel and two squat funnels, a
//          heavy twin-barrel turret in a sloped drum, a twin-emitter laser in an armoured ball.
//   ?part=hull         the ship with both mounts' rings empty (a 19-20-unit hull in a 24-unit frame, 1024 px)
//   ?part=gun&rot=k&n=N   the main gun alone, turned to heading k of N (0 = east, clockwise on screen), in a 9.75-unit
//                      frame (416 px) centred on its turning point, its shadow on the deck (a shadow catcher)
//   ?part=aa&rot=k&n=N    the laser mount alone, the same way (3.75 units, 160 px)
//   ?part=flash        the main gun's muzzle flash alone, facing +x, its origin the frame's middle (6 units, 256 px)
// Every part has the same 42.67 px a unit, so they line up on the hull at 1:1.
// Marks: hull: gun, aa (the mounts' turning points), funnel, bow, stern; gun: muzzle; aa: emit.
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
const Q = new URLSearchParams(location.search), PART = Q.get('part') || 'hull';
const FW = { hull: 24, gun: 9.75, aa: 3.75, flash: 6 }[PART] || 24; // (frame widths in world units: 1024/24 px a unit in every part)
export const config = { pad: false, size: Math.round(FW * 1024 / 24) };
export default function (L) {
  const { box, cyl, hcyl, beam, mesh, sphere, M, THREE, TEAM } = L;
  const v = Q.get('v') || 'a', rot = +(Q.get('rot') || 0), n = +(Q.get('n') || 16);
  L.seed(v === 'a' ? 901 : v === 'b' ? 902 : 903);
  const W = FW;
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100);
  cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  L.useCamera(cam);
  const nc = { dirt: 0, cast: false };
  const red = /^#ff5a6e$/i.test(TEAM), glow = M.emit(red ? '#ff2a40' : TEAM, red ? 1.4 : 1.1);
  const teamP = M.paint('#' + new THREE.Color(TEAM).multiplyScalar(0.7).getHexString(), { rivets: false });
  const lit = { day: 0.35, morning: 0.55, evening: 1.2, night: 1.6 }[L.TOD] ?? 0.35;
  const warm = M.emit('#ffc27a', 0.85), mull = M.plain('#1c2024', 0.6, 0.3), dark = M.paint('#24292e', { rivets: false });
  const lens = M.emit('#c8f6ff', 2.6), lensRed = M.emit('#ff4a3a', 2.4);
  // the look's palette
  const PAL = {
    a: { hull: M.paint('#353c43', { panelW: 512, panelH: 512, rivets: false, rough: 0.6 }), deck: M.paint('#3e454c', { panelW: 512, rivets: false, rough: 0.75 }),
      house: M.plain('#58616a', 0.7, 0.2), gun: M.plain('#545d66', 0.6, 0.25), panel: M.plain('#30373e', 0.75, 0.2) },
    b: { hull: M.paint('#30373d', { panelW: 512 }), deck: M.paint('#56605a', { panelW: 256, panelH: 256, rivets: false }),
      house: M.paint('#d9d5ca', { panelW: 128, panelH: 512, rivets: false }), gun: M.paint('#7b8287', { rivets: true }) },
    c: { hull: M.paint('#363b41', { panelW: 128, panelH: 128 }), deck: M.paint('#4b4f53', { panelW: 256, panelH: 128 }),
      house: M.paint('#50565c', { panelW: 128, panelH: 128 }), gun: M.paint('#555b61', { panelW: 128, panelH: 128 }) },
  }[v];
  const steel = M.plain('#6a7178', 0.35, 0.8);
  // a convex faceted solid from points (flat shaded), with planar UVs for the paint texture
  function convex(pts, mat, o = {}) {
    const g = new ConvexGeometry(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + p.getZ(i) * 0.7) / 2; uv[i * 2 + 1] = (p.getY(i) + p.getZ(i) * 0.7) / 2; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return mesh(g, mat, 0, 0, 0, o);
  }
  // a block that tapers from a bottom rectangle to a smaller top one (faceted sides)
  const taper = (x0, x1, zh, y0, y1, tx0, tx1, tzh, mat, o = {}) => convex([[x0, y0, -zh], [x1, y0, -zh], [x0, y0, zh], [x1, y0, zh], [tx0, y1, -tzh], [tx1, y1, -tzh], [tx0, y1, tzh], [tx1, y1, tzh]], mat, o);
  const shadowCatcher = (y) => { const g = new THREE.PlaneGeometry(W * 2, W * 2); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: 0.42, color: 0x05090c })); m.position.y = y; m.receiveShadow = true; m.userData.decal = true; L.getRoot().add(m); };

  // ---------------------------------------------------------------- dimensions per look
  const D = { a: { len: 19.6, half: 1.72, bow: 6.2, HH: 1.0, gunX: 5.2, aaX: -5.9, aaY: 0.55 },
    b: { len: 19.2, half: 1.85, bow: 4.6, HH: 1.0, gunX: 5.4, aaX: -6.4, aaY: 0.45 },
    c: { len: 19.4, half: 2.05, bow: 4.0, HH: 1.05, gunX: 5.0, aaX: -6.2, aaY: 0.6 } }[v];
  const AAS = 1.4; // (the laser mounts are drawn 1.4 times their modelled size, so they read at game zoom)
  const XS = -D.len / 2 - 0.2, XB = D.len / 2 - 0.2, HH = D.HH, half = D.half, bow = D.bow;

  // ================================================================== the main gun (its own frame, turned)
  function gunPart(g, fireMarks) {
    const G = { parent: g };
    if (v === 'a') {
      // a low faceted gun house, wedge-nosed, one long slim barrel out of a faceted sleeve
      const P = [[-1.15, 0, -0.95], [-1.15, 0, 0.95], [0.55, 0, -1.0], [0.55, 0, 1.0], [1.25, 0, -0.45], [1.25, 0, 0.45],
        [-1.0, 0.62, -0.62], [-1.0, 0.62, 0.62], [0.35, 0.72, -0.55], [0.35, 0.72, 0.55], [0.85, 0.5, -0.25], [0.85, 0.5, 0.25]];
      const m = convex(P, PAL.gun, { dirt: 0.15 }); g.add(m);
      const s2 = convex([[0.9, 0.18, -0.2], [0.9, 0.18, 0.2], [0.9, 0.52, -0.16], [0.9, 0.52, 0.16], [1.75, 0.27, -0.12], [1.75, 0.27, 0.12], [1.75, 0.45, -0.1], [1.75, 0.45, 0.1]], PAL.gun, { dirt: 0 }); g.add(s2);
      hcyl(0.075, 2.6, PAL.gun, 1.7 + 1.3, 0.36, 0, { ...G, dirt: 0 });
      hcyl(0.1, 0.18, dark, 4.25, 0.36, 0, { ...G, dirt: 0 });
      // sensor window and a team crease on the roof
      box(0.22, 0.03, 0.5, M.plain('#0d1418', 0.2, 0.6), -0.2, 0.71, 0, { ...G, ...nc, ry: 0 });
      beam([-0.95, 0.63, -0.6], [0.32, 0.73, -0.53], 0.04, 0.02, glow, { ...G, ...nc }); beam([-0.95, 0.63, 0.6], [0.32, 0.73, 0.53], 0.04, 0.02, glow, { ...G, ...nc });
      fireMarks.muzzle = [4.4, 0.36, 0];
    } else if (v === 'b') {
      // an open-backed box shield: flat riveted plates, a sloped front, one thick barrel with a muzzle brake
      cyl(0.95, 0.18, dark, 0, 0, 0, { seg: 28, ...G });
      box(1.7, 0.75, 1.5, PAL.gun, -0.2, 0.15, 0, { ...G, dirt: 0.4 });
      { const gg = new THREE.BoxGeometry(0.12, 0.85, 1.5); gg.translate(0, 0.42, 0); const mm = mesh(gg, PAL.gun, 0.7, 0.13, 0, { ...G, dirt: 0.3 }); mm.rotation.z = 0.45; }
      box(0.9, 0.05, 1.3, M.grating, -1.45, 0.2, 0, { ...G, dirt: 0 });                       // the open loading platform behind
      for (const s of [-1, 1]) box(0.9, 0.5, 0.05, M.paint('#c49a2c', { rivets: false }), -1.45, 0.25, s * 0.63, { ...G, dirt: 0 });
      hcyl(0.17, 0.9, steel, 1.0, 0.5, 0, { ...G });                                           // recoil sleeve
      hcyl(0.11, 2.3, PAL.gun, 2.45, 0.5, 0, { ...G, dirt: 0.2 });
      hcyl(0.17, 0.42, dark, 3.6, 0.5, 0, { ...G, dirt: 0 });                                  // muzzle brake
      for (const dx of [-0.08, 0.08]) box(0.06, 0.06, 0.4, M.plain('#0b0c0d', 0.9), 3.6 + dx, 0.47, 0, { ...G, ...nc });
      // a searchlight and a hatch on the roof, hazard edge on the shield
      cyl(0.16, 0.18, steel, -0.6, 0.9, -0.45, { ...G }); sphere(0.1, M.emit('#fff1d6', 1.8), -0.48, 1.0, -0.45, { ...G, cast: false });
      cyl(0.22, 0.05, dark, -0.5, 0.9, 0.35, { ...G, seg: 18 });
      box(0.1, 0.05, 1.5, M.hazard, 0.36, 0.9, 0, { ...G, dirt: 0 });
      box(1.2, 0.03, 0.08, teamP, -0.3, 0.9, -0.73, { ...G, dirt: 0 }); box(1.2, 0.03, 0.08, teamP, -0.3, 0.9, 0.73, { ...G, dirt: 0 });
      fireMarks.muzzle = [3.85, 0.5, 0];
    } else {
      // a heavy sloped drum: round back, a thick sloped faceplate, two barrels in armoured sleeves
      cyl(1.2, 0.6, PAL.gun, -0.2, 0, 0, { seg: 36, rTop: 1.05, ...G, dirt: 0.3 });
      { const P = [[0.1, 0, -1.15], [0.1, 0, 1.15], [1.15, 0, -0.95], [1.15, 0, 0.95], [0.1, 0.75, -1.0], [0.1, 0.75, 1.0], [0.75, 0.62, -0.85], [0.75, 0.62, 0.85]]; g.add(convex(P, PAL.gun, { dirt: 0.25 })); }
      cyl(1.05, 0.15, PAL.gun, -0.2, 0.6, 0, { seg: 36, rTop: 0.95, ...G, dirt: 0.2 });
      for (const s of [-1, 1]) {
        hcyl(0.2, 0.7, steel, 1.2, 0.42, s * 0.42, { ...G });
        hcyl(0.12, 2.4, PAL.gun, 2.6, 0.42, s * 0.42, { ...G, dirt: 0.15 });
        hcyl(0.15, 0.25, dark, 3.85, 0.42, s * 0.42, { ...G, dirt: 0 });
      }
      // rangefinder ears and a commander's cupola, the team ring round the roof
      hcyl(0.1, 2.5, dark, -0.55, 0.62, 0, { axis: 'z', ...G, dirt: 0 });
      for (const s of [-1, 1]) cyl(0.13, 0.12, dark, -0.55, 0.52, s * 1.25, { seg: 14, ...G });
      cyl(0.28, 0.22, PAL.gun, -0.75, 0.75, -0.45, { seg: 18, ...G }); box(0.18, 0.04, 0.05, M.plain('#0d1418', 0.2, 0.6), -0.6, 0.9, -0.45, { ...G, ...nc });
      L.hoop(0.98, 0.03, glow, -0.2, 0.76, 0, { ...G, ...nc });
      fireMarks.muzzle = [4.0, 0.42, 0];
    }
  }
  // ================================================================== the laser mount (its own frame, turned)
  function aaPart(g, fm) {
    const G = { parent: g };
    if (v === 'a') {
      // a faceted box on a low drum: a flat round lens in its nose, two blade radiators down its back
      cyl(0.55, 0.15, dark, 0, 0, 0, { seg: 8, ry: Math.PI / 8, ...G });
      g.add(convex([[-0.6, 0.15, -0.42], [-0.6, 0.15, 0.42], [0.45, 0.15, -0.42], [0.45, 0.15, 0.42], [-0.5, 0.62, -0.26], [-0.5, 0.62, 0.26], [0.32, 0.6, -0.24], [0.32, 0.6, 0.24], [0.72, 0.36, 0]], PAL.gun, { dirt: 0.1 }));
      hcyl(0.15, 0.22, dark, 0.66, 0.38, 0, { ...G, dirt: 0 }); hcyl(0.11, 0.04, lens, 0.79, 0.38, 0, { ...G, ...nc });
      for (const s of [-1, 1]) box(0.55, 0.32, 0.04, M.plain('#2b3036', 0.5, 0.6), -0.35, 0.62, s * 0.13, { ...G, dirt: 0 });
      box(0.6, 0.02, 0.04, glow, -0.1, 0.62, 0, { ...G, ...nc });
      fm.emit = [0.82, 0.38, 0];
    } else if (v === 'b') {
      // a pedestal and a yoke holding the emitter tube, a stack of radiator fins and a cable loop
      cyl(0.45, 0.35, PAL.gun, 0, 0, 0, { seg: 20, ...G, dirt: 0.4 });
      for (const s of [-1, 1]) box(0.45, 0.55, 0.08, PAL.gun, 0, 0.3, s * 0.36, { ...G, dirt: 0.3 });
      hcyl(0.17, 1.2, steel, 0.2, 0.68, 0, { ...G });
      hcyl(0.22, 0.2, dark, 0.8, 0.68, 0, { ...G, dirt: 0 }); hcyl(0.14, 0.04, lens, 0.92, 0.68, 0, { ...G, ...nc });
      for (let k = 0; k < 6; k++) box(0.05, 0.42, 0.6, M.plain('#8b9196', 0.4, 0.7), -0.45 + k * 0.1, 0.5, 0, { ...G, dirt: 0 });
      beam([-0.3, 0.95, 0.25], [0.1, 0.9, 0.2], 0.05, 0.05, M.plain('#151618', 0.9), { ...G });
      box(0.35, 0.03, 0.06, M.hazard, 0.15, 0.86, 0, { ...G, dirt: 0 });
      fm.emit = [0.95, 0.68, 0];
    } else {
      // an armoured ball in a collar, two emitters side by side, a sensor eye between them
      cyl(0.72, 0.3, PAL.gun, 0, 0, 0, { seg: 24, rTop: 0.65, ...G, dirt: 0.3 });
      const ball = sphere(0.55, PAL.gun, 0, 0.62, 0, { ...G, dirt: 0.2 });
      for (const s of [-1, 1]) { hcyl(0.12, 0.6, steel, 0.6, 0.62, s * 0.24, { ...G }); hcyl(0.15, 0.12, dark, 0.92, 0.62, s * 0.24, { ...G, dirt: 0 }); hcyl(0.1, 0.03, lens, 0.99, 0.62, s * 0.24, { ...G, ...nc }); }
      sphere(0.09, lensRed, 0.5, 0.78, 0, { ...G, cast: false });
      L.hoop(0.66, 0.025, glow, 0, 0.3, 0, { ...G, ...nc });
      void ball; fm.emit = [1.0, 0.62, 0];
    }
  }

  // ================================================================== parts in their own frames
  if (PART === 'gun' || PART === 'aa') {
    const g = new THREE.Group(); g.position.set(0, PART === 'aa' ? HH + D.aaY : HH, 0); g.rotation.y = -rot * (Math.PI * 2 / n); L.getRoot().add(g);
    const fm = {};
    (PART === 'gun' ? gunPart : aaPart)(g, fm);
    if (PART === 'aa') g.scale.setScalar(AAS);
    for (const [k, p] of Object.entries(fm)) L.mark(k, p[0], p[1], p[2], g);
    L.mark('pivot', 0, 0, 0, g);
    shadowCatcher((PART === 'aa' ? HH + D.aaY : HH) + 0.002);
    return;
  }
  if (PART === 'flash') {
    // the muzzle blast seen from above: a hot core and a forward cone, side jets out of a muzzle brake (b, c), a ring
    // of smoke pushed out round the muzzle. Origin = the muzzle, firing along +x.
    const g = new THREE.Group(); L.getRoot().add(g);
    const cone = (len, r, mat, x, s = 0) => { const gg = new THREE.ConeGeometry(r, len, 18, 1, true); gg.rotateZ(-Math.PI / 2); gg.translate(len / 2, 0, 0); const m = mesh(gg, mat, x, 0.4, 0, { parent: g, cast: false, dirt: 0 }); m.rotation.y = s; return m; };
    const hot = M.emit('#fff4d6', 4.5), orange = M.emit('#ffae4a', 3.2), deep = M.emit('#ff7030', 2.2);
    sphere(0.32, hot, 0.05, 0.4, 0, { parent: g, cast: false });
    cone(1.9, 0.42, orange, 0); cone(1.1, 0.26, hot, 0.05);
    if (v !== 'a') for (const s of [-1, 1]) { const m = cone(0.8, 0.2, deep, -0.25, s * Math.PI / 2 * 0.95); m.position.z = s * 0.05; }
    else for (const s of [-1, 1]) cone(1.2, 0.18, deep, 0, s * 0.35);
    const smoke = new THREE.MeshStandardMaterial({ color: '#9a9b9f', roughness: 1, transparent: true, opacity: 0.55 });
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, r = 0.55 + L.rnd() * 0.3; sphere(0.28 + L.rnd() * 0.15, smoke, 0.5 + Math.cos(a) * r * 1.4, 0.3, Math.sin(a) * r, { parent: g, cast: false }); }
    return;
  }

  // ================================================================== the hull
  const hullShape = (inset) => {
    const s = new THREE.Shape(), h = half - inset, xs = XS + inset, xb = XB - inset * 2.2, r = v === 'c' ? 0.7 : 0.45;
    if (v === 'a') {
      // a wave-piercing knife bow: straight, fine lines; a transom with chamfered corners
      s.moveTo(xs + r, -h * 0.92); s.lineTo(xb - bow, -h); s.lineTo(xb - bow * 0.45, -h * 0.62); s.lineTo(xb, 0);
      s.lineTo(xb - bow * 0.45, h * 0.62); s.lineTo(xb - bow, h); s.lineTo(xs + r, h * 0.92); s.lineTo(xs, h * 0.92 - r); s.lineTo(xs, -h * 0.92 + r); s.lineTo(xs + r, -h * 0.92);
    } else {
      s.moveTo(xs + r, -h); s.lineTo(xb - bow, -h);
      s.quadraticCurveTo(xb - bow * 0.2, -h * (v === 'c' ? 0.85 : 0.75), xb, v === 'c' ? -h * 0.12 : 0);
      if (v === 'c') s.lineTo(xb, h * 0.12);
      s.quadraticCurveTo(xb - bow * 0.2, h * (v === 'c' ? 0.85 : 0.75), xb - bow, h);
      s.lineTo(xs + r, h); s.quadraticCurveTo(xs, h, xs, h - r); s.lineTo(xs, -h + r); s.quadraticCurveTo(xs, -h, xs + r, -h);
    }
    return s;
  };
  const ext = (shape, depth, mat, y, o = {}) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 }); g.rotateX(-Math.PI / 2); return mesh(g, mat, 0, y, 0, o); };
  // the hull: a flared lower hull, the deck slightly inset (a tumblehome on the faceted look)
  ext(hullShape(-0.06), HH * 0.55, PAL.hull, 0, { dirt: 0.2 });
  ext(hullShape(v === 'a' ? 0.1 : 0), HH * 0.45, PAL.hull, HH * 0.55, { dirt: 0.2 });
  ext(hullShape(v === 'a' ? 0.18 : 0.1), 0.04, PAL.deck, HH, { dirt: 0.15 });
  // the team light round the deck edge (sixteen lengths, as the cargo ships)
  {
    const pts = hullShape(v === 'a' ? 0.14 : 0.05).getSpacedPoints(192), N = 16, per = Math.ceil((pts.length - 1) / N);
    for (let c = 0; c < N; c++) {
      const run = pts.slice(c * per, Math.min(pts.length, (c + 1) * per + 1)), l = [], r = [];
      run.forEach((q, i) => {
        const a = run[Math.max(0, i - 1)], b = run[Math.min(run.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        l.push(new THREE.Vector2(q.x - dy / d * 0.035, q.y + dx / d * 0.035)); r.push(new THREE.Vector2(q.x + dy / d * 0.035, q.y - dx / d * 0.035));
      });
      if (run.length > 1) ext(new THREE.Shape([...l, ...r.reverse()]), 0.025, glow, HH + (v === 'b' ? 0.2 : 0.045), nc);
    }
  }
  if (v !== 'a') { // a bulwark rim (b) or an armour coaming (c)
    const s = hullShape(0); s.holes.push(new THREE.Path(hullShape(0.1).getPoints(24)));
    ext(s, v === 'b' ? 0.2 : 0.06, PAL.hull, HH, { dirt: 0 });
  }
  const nav = (x, y, z, hex) => { sphere(0.11, M.emit(hex, 3.2), x, y, z, { cast: false }); L.pointLight(hex, 1.2 * lit, x, y + 0.2, z, 1.6); };
  function winZ(x0, x1, y, z, sz, k) { const w = (x1 - x0) / k; box(x1 - x0, 0.12, 0.08, mull, (x0 + x1) / 2, y - 0.02, z + sz * 0.03, nc); for (let i = 0; i < k; i++) box(w * 0.75, 0.13, 0.1, warm, x0 + w * (i + 0.5), y, z + sz * 0.04, nc); }
  function ring(x, r, y) { cyl(r, 0.06, dark, x, y, 0, { seg: 36, dirt: 0 }); L.hoop(r - 0.05, 0.025, M.plain('#7a8087', 0.4, 0.7), x, y + 0.06, 0, { cast: false }); const g = new THREE.RingGeometry(r, r + 0.14, 40); g.rotateX(-Math.PI / 2); mesh(g, M.hazard, x, y + 0.01, 0, nc); }
  const flood = (x, y, z, ax, az) => { box(0.16, 0.07, 0.16, dark, x, y, z, { dirt: 0 }); box(0.1, 0.03, 0.1, M.emit('#e8fbff', 2.2), x, y + 0.07, z, nc); L.pointLight('#fff1d6', 2.4 * lit, x + (ax - x) * 0.45, y + 0.5, z + (az - z) * 0.45, 3); };

  let funnel = [0, 0, 0];
  if (v === 'a') {
    // one faceted deckhouse: two stepped tapering blocks, the bridge glazing a dark slit across its front face,
    // flat sensor panels set in the faces, an integrated faceted mast; vertical-launch cells forward of it
    convex([[-4.0, HH, -1.3], [-4.0, HH, 1.3], [2.3, HH, -1.3], [2.3, HH, 1.3], [2.9, HH, -0.7], [2.9, HH, 0.7],
      [-3.4, HH + 1.15, -0.7], [-3.4, HH + 1.15, 0.7], [1.6, HH + 1.15, -0.75], [1.6, HH + 1.15, 0.75], [2.0, HH + 1.0, 0]], PAL.house, { dirt: 0.1 });
    convex([[-2.4, HH + 1.1, -0.72], [-2.4, HH + 1.1, 0.72], [1.4, HH + 1.1, -0.72], [1.4, HH + 1.1, 0.72],
      [-1.9, HH + 1.85, -0.42], [-1.9, HH + 1.85, 0.42], [0.9, HH + 1.85, -0.42], [0.9, HH + 1.85, 0.42]], PAL.house, { dirt: 0.05 });
    convex([[-1.3, HH + 1.8, -0.45], [-1.3, HH + 1.8, 0.45], [0.7, HH + 1.8, -0.45], [0.7, HH + 1.8, 0.45], [-0.35, HH + 3.0, 0]], PAL.house, { dirt: 0 }); // the mast pyramid
    // radar-absorbent panels: darker plates set on the lower block's flanks
    for (const s2 of [-1, 1]) for (let k = 0; k < 3; k++) { const x = -2.9 + k * 1.6; convex([[x, HH + 0.15, s2 * 1.22], [x + 1.2, HH + 0.15, s2 * 1.22], [x + 0.05, HH + 0.95, s2 * 0.83], [x + 1.15, HH + 0.95, s2 * 0.83], [x, HH + 0.15, s2 * 1.16], [x + 1.2, HH + 0.15, s2 * 1.16]], PAL.panel, { dirt: 0 }); }
    // a team chevron on the foredeck and a team crease along the house's top edges
    for (const s2 of [-1, 1]) { beam([3.15, HH + 0.045, 0], [4.0, HH + 0.045, s2 * 0.9], 0.22, 0.02, teamP, { dirt: 0 }); beam([-3.4, HH + 1.16, s2 * 0.7], [1.6, HH + 1.16, s2 * 0.75], 0.05, 0.03, glow, nc); }
    // the bridge slit: dark glazing across the upper block's front with lit panes
    { const z0 = -0.55, z1 = 0.55; beam([1.2, HH + 1.5, z0], [1.2, HH + 1.5, z1], 0.14, 0.14, M.plain('#0d1418', 0.15, 0.6), nc);
      for (let k = 0; k < 8; k++) { const z = z0 + (k + 0.5) * (z1 - z0) / 8; box(0.06, 0.06, 0.1, warm, 1.25, HH + 1.53, z, nc); } }
    // radar panels: flat dark octagons on the four faces of the mast block (just their tops show)
    for (const [x, z] of [[0.3, 0], [-1.0, 0], [-0.35, -0.3], [-0.35, 0.3]]) cyl(0.16, 0.03, M.plain('#262d33', 0.3, 0.5), x, HH + 2.25, z, { seg: 8, dirt: 0 });
    sphere(0.09, M.emit('#ffffff', 3), -0.35, HH + 3.0, 0, { cast: false });
    nav(1.0, HH + 1.25, -1.22, '#ff2a22'); nav(1.0, HH + 1.25, 1.22, '#22ff6a');
    // a flush exhaust: a dark grille slot in the aft block's roof
    box(1.1, 0.04, 0.7, M.grille('#2a2e33'), -2.8, HH + 1.1, 0, { dirt: 0 }); funnel = [-2.8, HH + 1.15, 0];
    // vertical-launch cells: a grid of hatches forward of the house
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { box(0.38, 0.03, 0.38, M.plain('#41484f', 0.6, 0.3), 2.95 + i * 0.44, HH + 0.04, (j - 1) * 0.44, { dirt: 0.2 }); }
    // a faceted breakwater ahead of the gun, a low faceted aft deckhouse under the laser, the stern ramp
    taper(D.gunX + 1.25, D.gunX + 1.45, 1.2, HH, HH + 0.22, D.gunX + 1.3, D.gunX + 1.4, 1.0, PAL.house, { dirt: 0 });
    taper(-7.2, -4.6, 1.05, HH, HH + D.aaY, -7.0, -4.8, 0.95, PAL.house, { dirt: 0.1 });
    box(1.0, 0.02, 2.2, M.plain('#22272c', 0.7, 0.2), XS + 0.65, HH + 0.04, 0, { dirt: 0 });                     // the stern well
    for (const s of [-1, 1]) for (const x of [XS + 0.5, XB - bow * 0.8]) cyl(0.06, 0.14, dark, x, HH + 0.04, s * (half - 0.45), { seg: 10, dirt: 0 });
    flood(2.6, HH + 1.1, 0.9, 4.5, 0.4); flood(2.6, HH + 1.1, -0.9, 4.5, -0.4);
    sphere(0.07, M.emit('#ffffff', 2.4), XS + 0.1, HH + 0.2, 0, { cast: false });
  } else if (v === 'b') {
    // a stepped white house like the cargo fleet's (two decks, a bridge with wings, lit windows), a lattice mast with
    // radar bars, one funnel with the team band; deck gear: a work crane, a liferaft rack, cable reels, crates
    const bx0 = -3.6, bx1 = 1.9, zh1 = half - 0.3, zh2 = half - 0.55;
    box(bx1 - bx0, 1.1, zh1 * 2, PAL.house, (bx0 + bx1) / 2, HH, 0, { dirtH: 0.6 });
    box(bx1 - bx0 - 1.6, 0.85, zh2 * 2, PAL.house, (bx0 + bx1) / 2 + 0.3, HH + 1.1, 0, { dirt: 0.25 });
    for (const s of [-1, 1]) { winZ(bx0 + 0.2, bx1 - 0.2, HH + 0.8, s * zh1, s, 9); winZ(bx0 + 1.1, bx1 - 0.6, HH + 1.7, s * zh2, s, 6); }
    const brx = bx1 - 0.55;
    box(0.75, 0.5, half * 2 + 0.3, PAL.house, brx, HH + 1.95, 0, { dirt: 0.1 });
    for (let k = 0; k < 12; k++) { const z = -half + (k + 0.5) * (2 * half) / 12; beam([brx + 0.38, HH + 2.0, z], [brx + 0.55, HH + 2.38, z], 0.18 * 0.8, 0.05, warm, nc); }
    box(0.78, 0.06, half * 2 + 0.4, dark, brx - 0.05, HH + 2.45, 0, { dirt: 0 });
    // lattice mast
    const mx = brx - 0.9;
    for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) beam([mx + a, HH + 1.95, b], [mx + a * 0.3, HH + 3.6, b * 0.3], 0.05, 0.05, steel);
    for (const y of [2.4, 2.9, 3.35]) box(0.45, 0.04, 0.45, steel, mx, HH + y, 0, { dirt: 0 });
    box(0.08, 0.04, 1.5, dark, mx, HH + 3.62, 0, { dirt: 0 }); box(0.06, 0.04, 1.0, dark, mx + 0.1, HH + 3.2, 0, { dirt: 0, ry: 0.6 });
    sphere(0.11, M.emit('#ffffff', 3.2), mx, HH + 3.85, 0, { cast: false });
    nav(brx, HH + 2.3, -half - 0.2, '#ff2a22'); nav(brx, HH + 2.3, half + 0.2, '#22ff6a');
    // the funnel aft on the house: team band, glowing ring, sooted top
    const fx = bx0 + 0.75;
    cyl(0.5, 1.0, PAL.house, fx, HH + 1.1, 0, { seg: 28, rTop: 0.42, dirt: 0.2, soot: 0.8 }); cyl(0.44, 0.22, teamP, fx, HH + 1.85, 0, { seg: 28, dirt: 0 });
    L.hoop(0.44, 0.02, glow, fx, HH + 2.0, 0, nc); cyl(0.3, 0.05, M.plain('#0b0b0c', 0.9), fx, HH + 2.1, 0, { seg: 24, dirt: 0 }); funnel = [fx, HH + 2.15, 0];
    // lifeboats, a work crane, crates and cable reels aft; the hazard-striped stern and a low gun deck forward
    for (const s of [-1, 1]) { hcyl(0.22, 1.2, M.paint('#e8701e', { rivets: false }), bx0 + 1.6, HH + 1.25, s * (half - 0.12), { axis: 'x', dirt: 0 }); }
    cyl(0.2, 0.7, M.paint('#d0a536', { rivets: false }), -4.4, HH, -1.1, { seg: 16, dirt: 0.3 });
    beam([-4.4, HH + 0.75, -1.1], [-2.6, HH + 1.1, -1.35], 0.13, 0.13, M.paint('#d0a536', { rivets: false }));
    box(0.7, 0.5, 0.6, M.ribbed('#6d7148', { period: 10 }), -4.7, HH, 1.1, { dirtH: 0.4 }); box(0.5, 0.4, 0.5, M.ribbed('#8a5a2e', { period: 10 }), -5.4, HH, 1.25, { dirtH: 0.4 });
    for (const z of [-1.2, 1.2]) hcyl(0.22, 0.3, M.plain('#3a2f25', 0.8), -7.8, HH + 0.22, z, { axis: 'z', dirt: 0.4 });
    box(0.9, 0.02, 2.8, M.hazard, XS + 0.6, HH + 0.04, 0, { dirt: 0 });
    // the laser's raised platform aft on a grating, railings round it
    box(1.9, D.aaY, 1.9, PAL.hull, D.aaX, HH, 0, { dirt: 0.3 }); box(1.95, 0.03, 1.95, M.grating, D.aaX, HH + D.aaY, 0, { dirt: 0 });
    // breakwater ahead of the gun, windlasses, bollards, the stern light
    box(0.3, 0.55, half * 2 - 0.8, M.paint('#4b5157', { panelW: 64 }), D.gunX + 1.7, HH, 0, { dirt: 0.3 });
    box(0.32, 0.03, half * 2 - 0.9, M.hazard, D.gunX + 1.7, HH + 0.55, 0, { dirt: 0 });
    for (const z of [-0.45, 0.45]) cyl(0.17, 0.22, dark, XB - 1.6, HH, z, { seg: 16 });
    for (const s of [-1, 1]) for (const x of [XS + 0.45, XB - bow * 0.9]) for (const dx of [0, 0.22]) cyl(0.06, 0.16, dark, x + dx, HH + 0.04, s * (half - 0.32), { seg: 12, dirt: 0 });
    flood(bx1 + 0.05, HH + 1.12, zh1 - 0.15, bx1 + 2.5, 0.6); flood(bx1 + 0.05, HH + 1.12, -zh1 + 0.15, bx1 + 2.5, -0.6);
    sphere(0.08, M.emit('#ffffff', 2.4), XS + 0.14, HH + 0.3, 0, { cast: false });
    P_beacon(mx, HH + 3.42, '#ffb347');
  } else {
    // armour belts down both flanks, a low casemate citadel with sloped faces and slit windows, two squat funnels,
    // a heavy tripod mast; riveted plates everywhere
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape(); sh.moveTo(-7.6, 0); sh.lineTo(5.8, 0); sh.lineTo(5.4, 0.28); sh.lineTo(-7.2, 0.28);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
      mesh(g, PAL.house, 0, HH * 0.42, s > 0 ? half + 0.24 : -half + 0.04, { dirt: 0.3 });
    }
    taper(-4.2, 2.4, 1.55, HH, HH + 1.05, -3.9, 2.0, 1.3, PAL.house, { dirt: 0.25 });
    taper(-2.4, 1.6, 1.15, HH + 1.05, HH + 1.75, -2.2, 1.25, 0.95, PAL.house, { dirt: 0.2 });
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) box(0.42, 0.05, 0.05, warm, -3.6 + k * 1.15, HH + 0.75, s * 1.43, nc);
    beam([1.3, HH + 1.55, -0.85], [1.3, HH + 1.55, 0.85], 0.12, 0.08, M.plain('#0d1418', 0.15, 0.6), nc);
    for (let k = 0; k < 7; k++) box(0.05, 0.05, 0.16, warm, 1.37, HH + 1.58, -0.72 + k * 0.24, nc);
    // tripod mast with a fire-control top
    const mx = -0.4;
    for (const [a, b] of [[0.5, 0], [-0.4, -0.55], [-0.4, 0.55]]) beam([mx + a, HH + 1.75, b], [mx, HH + 3.4, 0], 0.09, 0.09, steel);
    cyl(0.35, 0.35, PAL.house, mx, HH + 3.2, 0, { seg: 16 }); box(0.1, 0.04, 1.3, dark, mx, HH + 3.6, 0, { dirt: 0 });
    sphere(0.11, M.emit('#ffffff', 3.2), mx, HH + 3.75, 0, { cast: false });
    nav(1.0, HH + 1.3, -1.5, '#ff2a22'); nav(1.0, HH + 1.3, 1.5, '#22ff6a');
    for (const fx of [-2.0, -3.1]) { cyl(0.45, 0.9, PAL.house, fx, HH + 1.05, 0, { seg: 24, rTop: 0.42, dirt: 0.2, soot: 0.8 }); cyl(0.43, 0.18, teamP, fx, HH + 1.7, 0, { seg: 24, dirt: 0 }); L.hoop(0.43, 0.02, glow, fx, HH + 1.85, 0, nc); cyl(0.3, 0.05, M.plain('#0b0b0c', 0.9), fx, HH + 1.96, 0, { seg: 20, dirt: 0 }); }
    funnel = [-2.55, HH + 2.0, 0];
    // a raised armoured barbette deck aft for the laser, a heavy breakwater forward, armoured hatches
    cyl(1.2, D.aaY, PAL.house, D.aaX, HH, 0, { seg: 28, dirt: 0.3 });
    { const P = [[D.gunX + 1.35, HH, -1.4], [D.gunX + 1.35, HH, 1.4], [D.gunX + 1.75, HH, -1.2], [D.gunX + 1.75, HH, 1.2], [D.gunX + 1.5, HH + 0.5, -1.25], [D.gunX + 1.5, HH + 0.5, 1.25], [D.gunX + 2.4, HH, 0]]; convex(P, PAL.house, { dirt: 0.2 }); }
    for (const x of [3.0, 3.8, -5.0]) for (const s of [-1, 1]) box(0.5, 0.06, 0.5, PAL.house, x, HH + 0.04, s * 0.7, { dirt: 0.3 });
    box(0.8, 0.02, 3.0, M.hazard, XS + 0.6, HH + 0.04, 0, { dirt: 0 });
    for (const z of [-0.5, 0.5]) cyl(0.2, 0.25, dark, XB - 1.5, HH, z, { seg: 16 });
    sphere(0.08, M.emit('#ffffff', 2.4), XS + 0.2, HH + 0.2, 0, { cast: false });
    flood(2.3, HH + 1.07, 1.1, 4.3, 0.4); flood(2.3, HH + 1.07, -1.1, 4.3, -0.4);
    P_beacon(mx, HH + 3.58, '#ffb347');
  }
  function P_beacon(x, y, hex) { sphere(0.12, M.emit(hex, 3), x, y, 0, { cast: false }); L.pointLight(hex, 1.5 * lit, x, y + 0.3, 0, 2); }
  // the mounts' empty rings
  ring(D.gunX, v === 'c' ? 1.15 : 0.95, HH + (v === 'c' ? 0.02 : 0.02));
  ring(D.aaX, (v === 'c' ? 0.7 : 0.55) * AAS, HH + D.aaY + 0.02);
  // a working light at the bow
  sphere(0.09, M.emit('#ffd9a0', 2), XB - 0.9, HH + 0.3, 0, { cast: false });
  L.mark('gun', D.gunX, HH, 0); L.mark('aa', D.aaX, HH + D.aaY, 0); L.mark('funnel', ...funnel); L.mark('bow', XB, HH, 0); L.mark('stern', XS, HH, 0);
}

// The Mandate Array (concepts, Dec 2026): a 3 x 3 megastructure that forges a rival colony's command authority. Four looks
// for the owner to pick from, on the Great Uplink's 3 x 3 pad and frame (30 x 30 world units, the middle of its nine tiles
// at the origin; the pad's 30 units across 0.62 of the frame):
//   ?v=a  Crown Dish: a red and white lattice tower with a big dish near its top, turned toward the horizon (toward the
//         colony it is taking), a lit feed horn, a control block and power cabinets at its foot.
//   ?v=b  Phased Wall: a raked steel frame holding a wall of square emitter panels (a phased array), each with a lit core;
//         equipment racks, coolant runs and a hut behind it.
//   ?v=c  Spire: a tall tapered steel spire on a finned concrete foot, three tilted rings round it, a lit tip.
//   ?v=d  Mast Cluster: six guyed masts round a squat central emitter (a ribbed dome with a lit coil crown), cables from
//         each mast's head down to it.
//   ?site=1|2  under construction (t5kit's build stages): 1 the footing poured, formwork and a crawler crane; 2 cut off
//         at 11 units, scaffolding round the rising tower. (The owner picked A, the Crown Dish, Dec 17 2026: the game's.)
// Marks: 'emit' (where the game's beam leaves it), 'base' (the middle of its foot).
import { site } from './t5kit.js';
const Q = new URLSearchParams(location.search);
const V = (Q.get('v') || 'a').toLowerCase(), SITE = +(Q.get('site') || 0);
// look A comes in two layers, as the Lance (part=base: the tower without its head; part=head&rot=k&n=N: the head alone,
// turned to way k of N; part=whole: both, the head at rot): the game turns the head to the colony it locks onto
const PART = Q.get('part') || 'base', ROT = +(Q.get('rot') ?? 6), NR = +(Q.get('n') || 16);
const PI = Math.PI;
export const config = { pad: false };

export default function (L) {
  const { box, cyl, hcyl, hoop, sphere, mesh, mark, ao, pointLight, pipe, M, THREE } = L;
  L.seed(9310 + V.charCodeAt(0));
  L.longPad(30, 30);
  L.frameCompoundOpts({ half: 15.12, width: 0.62, cy: 0.68 });
  const R = L.rnd, RR = (a, b) => a + (b - a) * R();
  const dark = L.TOD === 'night' || L.TOD === 'evening', NB = L.TOD === 'night' ? 2.2 : L.TOD === 'evening' ? 1.5 : 1;
  const T = {
    conc: M.rough('#a39b8e'), concD: M.rough('#857d71'), concL: M.rough('#b5ad9f'),
    steel: M.steel, chrome: M.chrome, white: M.paint('#e9e7e1', { rivets: false, rough: 0.45 }),
    red: M.paint('#b8392b', { rivets: false, rough: 0.55 }), grey: M.paint('#5b6168', { metal: 0.4 }),
    greyD: M.paint('#41464c', { rivets: false, metal: 0.5 }), team: M.paint(L.TEAM, { rivets: false, rough: 0.5 }),
    nc: { dirt: 0, cast: false },
  };
  // the override light: a hard violet-white (the forged channel), brighter after dark; the team colour on the panels
  const core = M.emit(dark ? '#e6d4ff' : '#cbb6ff', dark ? 4.2 : 2.6);
  const teamGlow = M.emit(L.TEAM, dark ? 3 : 1.6);
  const redL = dark ? M.emit('#ff3a22', 3) : M.plain('#a0281c', 0.4, 0.1);
  const amber = dark ? M.emit('#ffc773', 1.8) : M.plain('#3b4652', 0.2, 0.3);

  // a straight member from a to b in `parent`'s space
  const strut = (a, b, w, mat, parent, h) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const m = mesh(new THREE.BoxGeometry(w, h ?? w, len), mat, 0, 0, 0, { parent, dirt: 0.2 });
    m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()); return m;
  };
  const wire = (a, b) => strut(a, b, 0.06, T.greyD, undefined);
  // a lattice leg run between two points, braced to its neighbours later
  const hut = (x, z, w, d, ry = 0) => {
    const g = L.group(x, 0, z, ry);
    box(w, 2.4, d, T.white, 0, 0, 0, { parent: g, dirt: 0.5, dirtH: 2.4 });
    box(w + 0.2, 0.22, d + 0.2, T.concL, 0, 2.4, 0, { parent: g, dirt: 0.3 });
    box(w + 0.02, 0.26, d + 0.02, T.team, 0, 2.04, 0, { parent: g, ...T.nc });
    box(w * 0.8, 0.5, 0.06, amber, 0, 1.2, d / 2 + 0.01, { parent: g, ...T.nc });
    box(0.7, 1.5, 0.06, T.greyD, w / 2 - 0.7, 0, d / 2 + 0.02, { parent: g, ...T.nc });
    if (dark) pointLight('#ffd9a6', 2.2 * NB, x, 1.6, z + d / 2 + 1.2, 6);
    return g;
  };
  const cabinet = (x, z) => { box(1.4, 1.8, 0.9, T.grey, x, 0, z, { dirt: 0.4 }); box(1.42, 0.2, 0.92, M.hazard, x, 1.5, z, T.nc); };
  ao(0, 0, 28, 28, 0.35);

  if (V === 'a') {
    // ---- the lattice tower: four legs from a 9-unit square at the foot to 3.6 at the top, X bracing, red and white bands
    const H = 21, B0 = 4.6, B1 = 1.8, levels = 7;
    box(11, 0.6, 11, T.concD, 0, 0, 0, { dirt: 0.6 });
    const leg = (s, t, y) => { const h = B0 + (B1 - B0) * (y / H); return [s * h, y, t * h]; };
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < levels; k++) {
      const y0 = 0.6 + (k / levels) * (H - 0.6), y1 = 0.6 + ((k + 1) / levels) * (H - 0.6), mat = k % 2 ? T.white : T.red;
      for (let c = 0; c < 4; c++) {
        const [s, t] = corners[c], [s2, t2] = corners[(c + 1) % 4];
        strut(leg(s, t, y0), leg(s, t, y1), 0.42, mat);
        strut(leg(s, t, y0), leg(s2, t2, y1), 0.16, T.grey); strut(leg(s2, t2, y0), leg(s, t, y1), 0.16, T.grey);
        strut(leg(s, t, y1), leg(s2, t2, y1), 0.24, mat);
      }
    }
    // the platform at the top: a deck and a rail; the head (the turned mount and the dish) turns on it
    const TY = H + 0.2;
    box(6.4, 0.35, 6.4, T.greyD, 0, H - 0.2, 0, { dirt: 0.3 });
    hoop(3.0, 0.08, T.steel, 0, TY + 0.8, 0);
    // red lights hung under the deck's four corners (where the turning dish never reaches)
    for (const [x, z] of [[-3.1, -3.1], [3.1, -3.1], [3.1, 3.1], [-3.1, 3.1]]) sphere(0.24, redL, x, H - 0.55, z, { cast: false });
    mark('bcnW', -3.1, H - 0.55, 3.1); mark('bcnE', 3.1, H - 0.55, 3.1);
    // ---- the head (part=head&rot=k&n=N: turned to way k of N, 0 east, then clockwise seen from above; the game turns it
    // to the colony it locks onto): the turned mount with its team band, the dish tilted up 33 degrees toward the horizon
    // that way, its four feed struts and lit violet feed horn, red lights round the rim
    const head = L.group(0, 0, 0, 0); head.userData.head = true;
    cyl(1.6, 1.4, T.white, 0, TY, 0, { seg: 24, parent: head });
    cyl(1.7, 0.3, T.team, 0, TY + 1.1, 0, { seg: 24, ...T.nc, parent: head });
    const dish = new THREE.Group(); dish.position.set(0, TY + 4.2, 0); dish.rotation.set(1.0, PI / 2, 0, 'YXZ'); head.add(dish);
    const DR = 6.6, F = 3.9;
    const pts = []; for (let k = 0; k <= 20; k++) { const r = (k / 20) * DR; pts.push(new THREE.Vector2(r, (r * r) / (4 * F))); }
    const bowl = mesh(new THREE.LatheGeometry(pts, 56), T.white, 0, 0, 0, { parent: dish, dirt: 0.2 }); bowl.material = T.white.clone(); bowl.material.side = THREE.DoubleSide;
    const HR = (DR * DR) / (4 * F);
    { const rim = new THREE.TorusGeometry(DR, 0.18, 8, 72); rim.rotateX(PI / 2); rim.translate(0, HR, 0); mesh(rim, T.team, 0, 0, 0, { parent: dish, ...T.nc }); }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * 2 * PI + PI / 4; strut([Math.cos(a) * DR * 0.95, HR, Math.sin(a) * DR * 0.95], [0, F - 0.4, 0], 0.18, T.grey, dish); }
    mesh(new THREE.CylinderGeometry(0.45, 0.8, 1.2, 20).translate(0, F - 0.1, 0), T.greyD, 0, 0, 0, { parent: dish });
    sphere(0.42, core, 0, F + 0.6, 0, { parent: dish, cast: false });
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * PI; sphere(0.15, redL, Math.cos(a) * DR, HR + 0.2, Math.sin(a) * DR, { parent: dish, cast: false }); }
    strut([0, -1.2, 0], [0, -4.0, 0], 0.9, T.greyD, dish);
    mark('emit', 0, F + 0.6, 0, dish);
    head.rotation.y = -ROT * (PI * 2 / NR);
    // the dish's shadow in the base layer, the same whichever way it turns: a round shadow-only disc at the dish's middle
    // (it draws nothing itself; transparent, so the glow pass and the build stages leave it out)
    if (PART === 'base') { const g = new THREE.CircleGeometry(DR * 0.8, 40); g.rotateX(-PI / 2); const m = mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, TY + 5.4, 0, { dirt: 0, cast: true }); m.castShadow = true; m.receiveShadow = false; }
    // cable runs down a leg, the control block and cabinets at its foot
    hut(9.4, 9.6, 6, 4);
    cabinet(-12.6, -4); cabinet(-12.6, -1.6);
    pipe([[-11.5, 0.35, -2.8], [-5.6, 0.35, -2.8], [-4.2, 1.2, -3.6]], 0.2, M.paint('#b8452e', { rivets: false }));
    if (dark) {
      // the feed's violet light falls on the dish from in front of it, whichever way it turns (the head's own render)
      const a = ROT * (PI * 2 / NR); if (PART === 'head') pointLight('#e6d4ff', 7 * NB, Math.cos(a) * 4, TY + 6, Math.sin(a) * 4, 12);
      if (PART === 'base') for (const [x, z] of [[-5.5, 5.5], [5.5, 5.5]]) pointLight('#eef4ff', 6 * NB, x, 1.2, z, 12);
    }
    mark('base', 0, 0.6, 0);
    if (PART === 'head') { L.hidePad(); for (const o of L.getRoot().children) if (o !== head && !o.isLight) o.visible = false; }
    else if (PART !== 'whole') head.visible = false;
  } else if (V === 'b') {
    // ---- the phased wall: a raked frame 22 wide, panels 5 x 3, leaning back to the north, facing south (the viewer)
    const W = 22, rows = 3, cols = 6, PW = W / cols, PH = 3.6, LEAN = 0.6, Z0 = 1.5, Y0 = 1.6;
    box(W + 2, 0.6, 4.6, T.concD, 0, 0, Z0 - 0.6, { dirt: 0.6 });
    const wall = new THREE.Group(); wall.position.set(0, Y0, Z0); wall.rotation.x = -LEAN; L.group(0, 0, 0).add(wall);
    const tileTex = L.canvasTex(256, (g, n) => {
      g.fillStyle = '#2c3036'; g.fillRect(0, 0, n, n);
      g.fillStyle = '#3c424a'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(8 + i * 62, 8 + j * 62, 54, 54);
      g.strokeStyle = 'rgba(200,210,220,0.25)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.strokeRect(8 + i * 62, 8 + j * 62, 54, 54);
    });
    const tileM = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.5, metalness: 0.5, vertexColors: true });
    const ARC = 20; // the wall curves round a point ARC units to the south: concave toward the colony it reaches for
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const u = -W / 2 + PW * (c + 0.5), a = u / ARC, x = Math.sin(a) * ARC, zc = ARC - Math.cos(a) * ARC, y = PH * (r + 0.5);
      const g = L.group(x, 0, zc, -a, wall);
      box(PW - 0.3, PH - 0.3, 0.5, tileM, 0, y - (PH - 0.3) / 2, 0, { parent: g, dirt: 0.2 });
      box(PW - 0.1, 0.12, 0.7, T.white, 0, y + PH / 2 - 0.12, 0, { parent: g, dirt: 0.2 });
      box(0.16, PH, 0.7, T.greyD, -PW / 2 + 0.08, y - PH / 2, 0, { parent: g, dirt: 0.2 });
      cyl(0.55, 0.2, (r + c) % 2 ? core : teamGlow, 0, y, 0.25, { parent: g, seg: 20, cast: false, dirt: 0 }).rotation.x = PI / 2;
      if (r === rows - 1) box(PW, 0.5, 0.8, T.team, 0, rows * PH, 0, { parent: g, ...T.nc });
      if (r === 0) box(PW, 1.2, 2.2, T.greyD, 0, -1.2, -0.9, { parent: g, dirt: 0.3 });
    }
    // the frame's edges, the team band along its crown, struts back down to the ground
    for (const s of [-1, 1]) { const a = s * (W / 2 + 0.3) / ARC; box(0.6, rows * PH + 0.5, 0.8, T.white, Math.sin(a) * ARC, 0, ARC - Math.cos(a) * ARC, { parent: wall, ry: -a, dirt: 0.3 }); }
    for (let c = 0; c <= cols; c += 2) {
      const x = -W / 2 + PW * c, top = rows * PH * 0.8;
      strut([x, Y0 + Math.cos(LEAN) * top, Z0 - Math.sin(LEAN) * top], [x, 0.6, Z0 - 7.5], 0.35, T.grey);
      box(1.2, 0.6, 1.2, T.concD, x, 0, Z0 - 7.5, { dirt: 0.5 });
    }
    sphere(0.22, redL, -W / 2 - 0.3, Y0 + Math.cos(LEAN) * rows * PH + 0.3, Z0 - Math.sin(LEAN) * rows * PH, { cast: false });
    sphere(0.22, redL, W / 2 + 0.3, Y0 + Math.cos(LEAN) * rows * PH + 0.3, Z0 - Math.sin(LEAN) * rows * PH, { cast: false });
    // racks and coolant behind it, a hut on the east end, cable trays out west
    for (let k = 0; k < 5; k++) { box(2.2, 2.0, 1.2, T.greyD, -8 + k * 4, 0, -10.5, { dirt: 0.4 }); box(2.22, 0.18, 1.22, T.team, -8 + k * 4, 1.6, -10.5, T.nc); }
    pipe([[-12, 1.4, -8.6], [12, 1.4, -8.6]], 0.3, M.paint('#d8dde2', { rivets: false }));
    pipe([[-12, 0.9, -8.0], [12, 0.9, -8.0]], 0.22, M.paint('#3f86b8', { rivets: false }));
    hut(9.6, 10.4, 6, 3.6); cabinet(-12.8, 9.8); cabinet(-10.6, 9.8);
    mark('emit', 0, Y0 + Math.cos(LEAN) * rows * PH * 0.55, Z0 - Math.sin(LEAN) * rows * PH * 0.55 + 0.6);
    if (dark) { pointLight('#e6d4ff', 8 * NB, 0, 5, Z0 + 6, 16); pointLight(L.TEAM, 3 * NB, -7, 4, Z0 + 4, 10); }
    mark('base', 0, 0.6, Z0);
  } else if (V === 'c') {
    // ---- the spire: a finned concrete foot, a tapered steel shaft, three tilted rings, a lit tip
    const H = 24;
    cyl(6.2, 1.2, T.concD, 0, 0, 0, { seg: 48, rTop: 5.6, dirt: 0.6, dirtH: 1.2 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 2 * PI + PI / 6, g = L.group(Math.cos(a) * 3.4, 1.2, Math.sin(a) * 3.4, -a);
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(3.2, 0); sh.lineTo(0, 7.5); sh.lineTo(0, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false }); geo.translate(0, 0, -0.3);
      mesh(geo, T.concL, 0, 0, 0, { parent: g, dirt: 0.4 });
    }
    cyl(2.6, H * 0.45, T.white, 0, 1.2, 0, { seg: 32, rTop: 1.8, dirt: 0.3, dirtH: 4 });
    cyl(2.7, 0.5, T.team, 0, 4.2, 0, { seg: 32, ...T.nc });
    cyl(1.8, H * 0.4, T.grey, 0, 1.2 + H * 0.45, 0, { seg: 24, rTop: 0.7, dirt: 0.2 });
    for (let k = 0; k < 5; k++) cyl(1.85 - k * 0.24, 0.25, k % 2 ? T.team : T.white, 0, 1.2 + H * 0.45 + 1.6 + k * 1.9, 0, { seg: 24, ...T.nc });
    const TIP = 1.2 + H * 0.85;
    cyl(0.25, 3.2, T.chrome, 0, TIP, 0, { seg: 12, rTop: 0.06 });
    sphere(0.9, core, 0, TIP + 0.2, 0, { cast: false });
    // three rings round it, each tilted another way, a lit band on its inner face
    const rings = [[7.2, 6.5, 0.35, 0.0], [5.6, 12.0, -0.42, 1.1], [3.9, 17.0, 0.5, 2.3]];
    for (const [r, y, tilt, az] of rings) {
      const g = new THREE.Group(); g.position.set(0, y, 0); g.rotation.set(tilt, az, 0, 'YXZ'); L.group(0, 0, 0).add(g);
      const t = new THREE.TorusGeometry(r, 0.3, 12, 96); t.rotateX(PI / 2); mesh(t, T.grey, 0, 0, 0, { parent: g, dirt: 0.1 });
      const b = new THREE.TorusGeometry(r - 0.4, 0.14, 8, 96); b.rotateX(PI / 2); mesh(b, core, 0, 0, 0, { parent: g, cast: false, dirt: 0 });
      for (let k = 0; k < 3; k++) { const a = (k / 3) * 2 * PI + az; strut([Math.cos(a) * (r - 0.3), 0, Math.sin(a) * (r - 0.3)], [Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6], 0.14, T.grey, g); }
    }
    sphere(0.22, redL, 0, TIP + 3.3, 0, { cast: false });
    hut(9.8, 9.8, 5.4, 4); cabinet(-12.6, 8.6); cabinet(-12.6, 11);
    pipe([[-11.5, 0.35, 9.6], [-6, 0.35, 9.6], [-4.4, 0.8, 4.2]], 0.2, M.paint('#b8452e', { rivets: false }));
    mark('emit', 0, TIP + 0.2, 0);
    if (dark) { pointLight('#e6d4ff', 9 * NB, 0, TIP, 2, 16); pointLight('#e6d4ff', 5 * NB, 0, 10, 6, 12); }
    mark('base', 0, 1.2, 0);
  } else {
    // ---- the mast cluster: six guyed masts in a ring round a squat ribbed emitter dome with a lit coil crown
    const RM = 9.2, MH = [17, 14, 19, 15, 18, 13.5];
    box(9.6, 0.6, 9.6, T.concD, 0, 0, 0, { dirt: 0.6 });
    const domeGeo = new THREE.SphereGeometry(3.8, 40, 20, 0, 2 * PI, 0, PI / 2);
    mesh(domeGeo, M.ribbed('#d9d6cf', { period: 18 }), 0, 0.6, 0, { dirt: 0.4, dirtH: 3 });
    cyl(4.0, 0.4, T.team, 0, 0.6, 0, { seg: 40, ...T.nc });
    cyl(1.3, 2.2, T.greyD, 0, 4.0, 0, { seg: 24, rTop: 1.0 });
    for (let k = 0; k < 4; k++) hoop(1.25 - k * 0.12, 0.12, k % 2 ? T.chrome : core, 0, 4.4 + k * 0.5, 0);
    sphere(0.7, core, 0, 6.6, 0, { cast: false });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 2 * PI + PI / 6, x = Math.cos(a) * RM, z = Math.sin(a) * RM, h = MH[k];
      box(1.6, 0.4, 1.6, T.concD, x, 0, z, { dirt: 0.5 });
      // a triangular lattice mast: three thin legs and rungs
      for (let q = 0; q < 3; q++) { const b = (q / 3) * 2 * PI; strut([x + Math.cos(b) * 0.45, 0.4, z + Math.sin(b) * 0.45], [x + Math.cos(b) * 0.3, h, z + Math.sin(b) * 0.3], 0.14, k % 2 ? T.red : T.white); }
      for (let y = 1.4; y < h; y += 1.6) hoop(0.38, 0.05, T.grey, x, y, z);
      // its head: a crossbar with two emitter pods, a cable down to the dome, a red light, three guys
      const g = L.group(x, h, z, -a);
      box(3.2, 0.3, 0.3, T.greyD, 0, 0, 0, { parent: g });
      for (const s of [-1.4, 1.4]) sphere(0.32, teamGlow, s, 0.3, 0, { parent: g, cast: false });
      sphere(0.18, redL, x, h + 0.7, z, { cast: false });
      strut([x, h - 0.2, z], [Math.cos(a) * 1.2, 5.2, Math.sin(a) * 1.2], 0.08, T.greyD);
      for (const d of [-0.7, 0, 0.7]) { const ga = a + d, gr = RM + 4.5; wire([x, h * 0.8, z], [Math.cos(ga) * Math.min(gr, 14), 0, Math.sin(ga) * Math.min(gr, 14)]); }
    }
    hut(10.6, 0.4, 4.2, 6.2, PI / 2); cabinet(-13, 0.6); cabinet(-13, -1.8);
    mark('emit', 0, 6.6, 0);
    if (dark) { pointLight('#e6d4ff', 9 * NB, 0, 7, 3, 14); for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * PI + PI / 6; pointLight(L.TEAM, 1.6 * NB, Math.cos(a) * RM, MH[k] + 0.6, Math.sin(a) * RM, 6); } }
    mark('base', 0, 0.6, 0);
  }
  // a little scatter on the pad: bolts of cable, a fuel drum or two
  for (let k = 0; k < 4; k++) { const x = RR(-13, 13), z = RR(11.5, 13.3); cyl(0.4, 0.9, M.paint('#b8452e', { rivets: false }), x, 0, z, { seg: 14, dirt: 0.5 }); }
  // the build stages: the finished scene cut down (t5kit), scaffolding round the tower, a crane beside it
  if (SITE) site(L, { ...T, dark: M.dark, amber, yellow: M.paint('#c9962a', { rivets: false, rough: 0.55, metal: 0.3 }), yellowD: M.paint('#9a7020', { rivets: false, rough: 0.6, metal: 0.3 }), rope: M.plain('#30302e', 0.5, 0.6) },
    SITE, { cut2: 11, scaf: V === 'a' ? [[0, 0, 10.5, 10.5, 22]] : [[0, 0, 12, 6, 14]], craneAt: [-9.5, 8.5, 0, 0, 22, 1.05] });
}

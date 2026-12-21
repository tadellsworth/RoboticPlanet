// SAM Launcher design options (?v=a|b|c), rendered in layers on the shared pad framing like the Flak Gun and the
// Mortar Pit (one tile, the 57-degree view, 512 finished).
//   ?part=base              the emplacement with an EMPTY turntable (A, C) or the cell deck with its mast stem (B);
//                           team band and beacon. B shows its loaded cells here: &load=k (cells still holding a round)
//   ?part=down              the base battle-damaged (below 30% armor), same framing; B: &load=k too
//   ?part=head&rot=k&n=N&load=k   the launcher alone, turned to direction k of N (0 = east, clockwise on screen),
//                           k rounds still loaded (A: 0..4, C: 0..2). B's head is its radar top (no rounds on it).
//                           No team colour on heads (one set serves every team, like the Flak Gun's).
//   ?item=missile           the missile in flight seen straight down, nose +x (W world units across), team band
//   ?item=missile&p=flame   its exhaust alone (an additive layer)
//
//   A  Box Battery: an armoured four-cell box launcher on a yoke, on a turntable in a low concrete revetment, a
//      ready-round magazine with a jib at the back.
//   B  Cell Deck: four vertical launch cells under hatches in a raised armoured deck; a lattice mast at the back
//      carries the turning search-and-track array. Rounds go up vertically and turn over toward the target.
//   C  Twin Rail: two rounds riding launch rails either side of a tracking dish, on a pedestal in a round pit; a
//      reload trolley with spare rounds stands by.
import { chamferRect, frustum, band, bagArc } from './milkit.js';
import { power } from './powerkit.js';

const P0 = new URLSearchParams(location.search);
const ITEM = P0.get('item') || 'launcher', V = P0.get('v') || 'a', PART = P0.get('part') || P0.get('p') || 'base';
const ROT = +(P0.get('rot') || 0), N = +(P0.get('n') || 16);
const CAP = { a: 4, b: 4, c: 2 }[V];
const LOAD = P0.has('load') ? +P0.get('load') : CAP;
const MW = +(P0.get('W') || 8);
export const config = ITEM === 'missile' ? { pad: false, size: 512 } : {};

// --------------------------------------------------------------------------------------------- the missiles
// Built along +x, nose +x, centred on the origin; `team` the band (null: a neutral grey band, for heads).
function buildMissile(L, parent, v, team, o = {}) {
  const { THREE, mesh, M } = L;
  const g = new THREE.Group(); parent.add(g);
  const lathe = (prof, mat) => { const pts = prof.map(([x, r]) => new THREE.Vector2(Math.max(0.0001, r), x)); const geo = new THREE.LatheGeometry(pts, 28); geo.rotateZ(-Math.PI / 2); return mesh(geo, mat, 0, 0, 0, { dirt: 0, parent: g }); };
  const fin = (x0, x1, span, th, mat, ang, r0 = 0) => {
    const s = new THREE.Shape(); s.moveTo(x0, r0); s.lineTo(x1, r0); s.lineTo(x1 - (x1 - x0) * 0.25, r0 + span); s.lineTo(x0 + (x1 - x0) * 0.05, r0 + span); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); geo.translate(0, 0, -th / 2);
    const m = mesh(geo, mat, 0, 0, 0, { dirt: 0, parent: g }); m.rotation.x = ang; return m;
  };
  const bandM = team ? M.paint(team, { rivets: false }) : M.paint('#7b8187', { rivets: false });
  const X4 = [0.785, 2.356, 3.927, 5.498], P4 = [0, Math.PI / 2, Math.PI, 1.5 * Math.PI];
  if (v === 'a') {
    // "Needle": a long pale-grey interceptor, a black radome, the band behind it, long body strakes, clipped tail fins
    const body = M.paint('#d6d8d4', { rivets: false, panelW: 512, panelH: 128 }), grey = M.paint('#59606a', { rivets: false });
    const r = 0.2;
    lathe([[-2.2, 0], [-2.2, r * 0.8], [-2.1, r], [1.55, r]], body);
    lathe([[1.53, r], [1.85, r]], bandM);
    lathe([[1.83, r], [2.2, r * 0.82], [2.5, r * 0.45], [2.66, 0.02]], M.plain('#1d1f22', 0.45, 0.3));
    lathe([[-2.32, r * 0.55], [-2.2, r * 0.78]], M.dark);
    for (const a of X4) fin(-1.4, 1.0, 0.16, 0.03, grey, a, r * 0.9);           // long low strakes
    for (const a of X4) fin(-2.2, -1.65, 0.42, 0.04, grey, a, r * 0.9);         // tail fins
  } else if (v === 'b') {
    // "Dart": a stubby dark booster with big fins, a slim white dart ahead of it with small canards, an amber tip
    const boost = M.paint('#3e444b', { rivets: true, panelW: 128 }), white = M.paint('#e4e2da', { rivets: false, panelW: 512 }), dk = M.paint('#2b2f34', { rivets: false });
    lathe([[-2.3, 0.18], [-2.2, 0.27], [-0.85, 0.27], [-0.7, 0.18]], boost);
    lathe([[-0.72, 0.18], [-0.55, 0.15], [1.9, 0.15]], white);
    lathe([[1.0, 0.152], [1.28, 0.152]], bandM);
    lathe([[1.88, 0.15], [2.25, 0.1], [2.5, 0.04], [2.58, 0.01]], M.paint('#d39a2a', { rivets: false }));
    lathe([[-2.42, 0.16], [-2.3, 0.22]], M.dark);
    for (const a of X4) fin(-2.25, -1.4, 0.5, 0.05, dk, a, 0.24);
    for (const a of X4) fin(-0.5, -0.1, 0.22, 0.03, white, a, 0.13);
    for (const a of X4) fin(1.45, 1.7, 0.12, 0.025, white, a, 0.13);
  } else {
    // "Arrow": a gunmetal round with a yellow warhead band, four delta wings at its middle, tail fins, a white tip
    const gun = M.paint('#4a5056', { rivets: false, panelW: 256, panelH: 128 }), yel = M.paint('#d6b03a', { rivets: false }), wing = M.paint('#3a3f44', { rivets: false });
    const r = 0.24;
    lathe([[-2.0, 0], [-2.0, r * 0.85], [-1.9, r], [1.25, r]], gun);
    lathe([[1.23, r], [1.5, r]], yel);
    lathe([[-0.35, r * 1.01], [-0.12, r * 1.01]], bandM);
    lathe([[1.48, r], [1.85, r * 0.8], [2.15, r * 0.4], [2.3, 0.02]], M.paint('#e7e5de', { rivets: false }));
    lathe([[-2.12, r * 0.6], [-2.0, r * 0.82]], M.dark);
    for (const a of X4) { const s = new THREE.Shape(); s.moveTo(-0.9, r); s.lineTo(0.5, r); s.lineTo(-0.55, r + 0.42); s.lineTo(-0.85, r + 0.42); s.closePath(); const geo = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false }); geo.translate(0, 0, -0.0175); const m = mesh(geo, wing, 0, 0, 0, { dirt: 0, parent: g }); m.rotation.x = a; }
    for (const a of X4) fin(-2.0, -1.55, 0.34, 0.04, wing, a, r * 0.95);
  }
  void P4; void o;
  return g;
}

export default function (L) {
  const { box, cyl, hcyl, mesh, sphere, group, mark, ao, pointLight, M, THREE, TEAM } = L;
  L.seed(911 + V.charCodeAt(0) * 7);
  const root = L.getRoot();

  // ===================================================================== the missile in flight (straight down)
  if (ITEM === 'missile') {
    const cam = new THREE.OrthographicCamera(-MW / 2, MW / 2, MW / 2, -MW / 2, 0.1, 200);
    cam.position.set(0, 60, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    L.getScene().traverse((o) => { if (o.isDirectionalLight) o.intensity *= 0.7; if (o.isHemisphereLight) o.intensity *= 0.75; });
    const g = new THREE.Group(); g.position.set(0.25, 0.8, 0); root.add(g);
    if (PART === 'flame') {
      const tail = { a: -2.32, b: -2.42, c: -2.12 }[V];
      const col = { a: '#ffd27a', b: '#ffc062', c: '#ffe3a0' }[V];
      const c1 = new THREE.ConeGeometry(V === 'b' ? 0.26 : 0.2, 1.6, 16); c1.rotateZ(Math.PI / 2); mesh(c1, M.emit(col, 2.4), tail - 0.8, 0, 0, { cast: false, dirt: 0, parent: g });
      const c2 = new THREE.ConeGeometry(0.12, 0.8, 12); c2.rotateZ(Math.PI / 2); mesh(c2, M.emit('#fff6dc', 3), tail - 0.4, 0, 0, { cast: false, dirt: 0, parent: g });
      return;
    }
    buildMissile(L, g, V, TEAM);
    return;
  }

  // ===================================================================== the launcher
  const gunM = M.paint('#596057', { rivets: false, metal: 0.45, rough: 0.5 }), armor = M.paint('#4f5559'), steelD = M.paint('#3c4146', { rivets: false });
  const sand = M.paint('#8c836c', { rivets: false }), olive = M.paint('#5d6247');
  const team = M.paint(TEAM, { rivets: false }), glow = M.emit(TEAM, 3);
  const capM = M.paint('#e6dcc0', { rivets: false }), soot = M.plain('#141414', 0.95, 0);
  const green = M.emit('#5cff8a', 3), red = M.emit('#ff4a3a', 3);
  const FLOOR = 0.14, cz = -0.1;
  const base = group(0, 0, 0, 0), B = { parent: base };
  const head = group(0, 0, 0, 0), H = { parent: head };
  const DOWN = PART === 'down';
  const isBase = PART === 'base' || DOWN;
  let headAt = [0, 0, cz], headY = 0, headScale = 1.15;

  // a scorched, broken look for the damaged base: dark burn decals, rubble, a few parts knocked over
  const scorch = (x, z, r, y = 0.01, a = 0.75) => {
    const t = L.canvasTex(128, (g2, n) => { const gr = g2.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(8,7,6,1)'); gr.addColorStop(0.55, 'rgba(20,16,12,0.8)'); gr.addColorStop(1, 'rgba(30,24,18,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, n, n); });
    const geo = new THREE.PlaneGeometry(r * 2, r * 2 * (0.7 + L.rnd() * 0.4)); geo.rotateX(-Math.PI / 2); geo.rotateY(L.rnd() * 3);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: a, depthWrite: false })); m.position.set(x, y, z); m.renderOrder = 2; root.add(m); return m;
  };
  const rubble = (x, z, r, n, mat) => { for (let i = 0; i < n; i++) { const s = 0.12 + L.rnd() * 0.28; const bx = box(s, s * (0.5 + L.rnd() * 0.6), s * (0.7 + L.rnd() * 0.6), mat || M.concrete, x + (L.rnd() - 0.5) * r * 2, 0, z + (L.rnd() - 0.5) * r * 2, { ry: L.rnd() * 3, dirt: 0.6 }); bx.rotation.z = (L.rnd() - 0.5) * 0.6; bx.rotation.x = (L.rnd() - 0.5) * 0.5; } };

  if (V === 'a') {
    // ------------------------------------------------------------------ A: Box Battery
    // low sloped concrete revetment (chamfered square), open at the back right for the loader
    const o0 = chamferRect(3.5, 3.5, 1.1), o1 = chamferRect(3.05, 3.05, 0.95), i0 = chamferRect(2.55, 2.55, 0.8);
    const wall = M.rough('#9b9384');
    frustum(L, o0, o1, 0, 0.75, wall, { z: cz, cap: true, ...B }); ao(0, cz, 7.2, 7.2, 0.45);
    // its sunken floor (a dark concrete disc inset into the cap)
    const fl = new THREE.Shape(); i0.forEach(([x, z], k) => (k ? fl.lineTo(x, -z) : fl.moveTo(x, -z)));
    const flg = new THREE.ShapeGeometry(fl); flg.rotateX(-Math.PI / 2); mesh(flg, M.rough('#7d776c'), 0, 0.752, cz, { dirt: 0, cast: false, ...B });
    band(L, o1, 0.16, 0.755, team, { z: cz, ...B });
    // turntable with hazard ring
    const ring = new THREE.RingGeometry(1.2, 1.5, 48); ring.rotateX(-Math.PI / 2); mesh(ring, M.hazard, 0, 0.758, cz, { dirt: 0, cast: false, ...B });
    cyl(1.18, 0.14, M.steel, 0, 0.75, cz, { seg: 48, dirt: 0, ...B });
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; cyl(0.045, 0.04, M.chrome, Math.cos(a) * 1.05, 0.89, cz + Math.sin(a) * 1.05, { seg: 8, dirt: 0, ...B }); }
    headAt = [0, 0.89, cz];
    // ready-round magazine at the back left: an armoured locker, two spare canisters on its cradle, a jib to lift them
    const mx = -2.4, mz = cz - 2.3;
    box(1.9, 0.95, 1.2, armor, mx, 0.75, mz, { ry: 0.785, dirt: 0.4, ...B });
    box(1.95, 0.08, 1.25, steelD, mx, 1.7, mz, { ry: 0.785, dirt: 0, ...B });
    for (const s of [-1, 1]) { const g2 = group(mx + s * 0.25, 1.78, mz + s * 0.25, 0.785 + Math.PI / 2, base); box(1.5, 0.36, 0.36, olive, 0, 0, 0, { parent: g2, dirt: 0.3 }); box(0.05, 0.38, 0.38, M.hazard, 0.6, 0, 0, { parent: g2, dirt: 0 }); }
    cyl(0.07, 2.2, M.steel, mx + 0.8, 0.75, mz + 0.8, { seg: 10, ...B });
    { const jib = group(mx + 0.8, 2.9, mz + 0.8, -0.5, base); box(1.9, 0.12, 0.12, M.paint('#c49a2c', { rivets: false }), -0.85, 0, 0, { parent: jib, dirt: 0 }); cyl(0.015, 0.7, M.dark, -1.7, -0.7, 0, { seg: 6, parent: jib }); box(0.16, 0.1, 0.16, M.dark, -1.7, -0.8, 0, { parent: jib }); }
    // fire-control cabinet at the front right of the floor
    box(0.7, 0.85, 0.5, armor, 2.05, 0.75, cz + 1.55, { ry: -0.785, dirt: 0.3, ...B });
    // team beacon mast at the back right
    cyl(0.05, 2.0, M.steel, 2.3, 0.75, cz - 1.9, { seg: 10, ...B });
    sphere(0.16, glow, 2.3, 2.8, cz - 1.9, { cast: false, ...B });
  } else if (V === 'b') {
    // ------------------------------------------------------------------ B: Cell Deck
    // a raised armoured deck, sloped concrete skirts, four launch cells under hatches, a lattice mast at the back right
    const o0 = chamferRect(3.4, 3.2, 0.7), o1 = chamferRect(3.0, 2.8, 0.55);
    frustum(L, o0, o1, 0, 0.95, M.rough('#968f82'), { z: cz + 0.2, ...B }); ao(0, cz + 0.2, 7, 6.6, 0.5);
    const deck = M.paint('#5a6066', { rivets: true, panelW: 128, panelH: 128 });
    box(5.7, 0.1, 5.3, deck, 0, 0.95, cz + 0.2, { dirt: 0.2, ...B });
    band(L, o1, 0.18, 1.06, team, { z: cz + 0.2, ...B });
    // the four cells, a 2 x 2 block at the front left of the deck, round a gas uptake
    const CX = -0.55, CZ = cz + 0.7, PIT = 1.35, HS = 1.12, TOP = 1.05;
    box(PIT * 2 + 0.5, 0.12, PIT * 2 + 0.5, M.paint('#474c52', { rivets: false }), CX, TOP, CZ, { dirt: 0.1, ...B });
    box(0.32, 0.16, PIT * 2 + 0.3, M.grille('#30353a'), CX, TOP + 0.02, CZ, { dirt: 0, ...B });        // uptake grille between the rows
    const cells = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    cells.forEach(([sx, sz], i) => {
      const x = CX + sx * PIT / 2, z = CZ + sz * PIT / 2, full = i >= CAP - LOAD;
      // hazard frame round each hatch
      for (const [w, d, dx, dz] of [[HS + 0.16, 0.08, 0, -HS / 2 - 0.04], [HS + 0.16, 0.08, 0, HS / 2 + 0.04], [0.08, HS, -HS / 2 - 0.04, 0], [0.08, HS, HS / 2 + 0.04, 0]]) box(w, 0.03, d, M.hazard, x + dx, TOP + 0.12, z + dz, { dirt: 0, cast: false, ...B });
      if (full) {
        const hatch = box(HS, 0.09, HS, M.paint('#666d74', { rivets: true, panelW: 128 }), x, TOP + 0.12, z, { dirt: 0.15, ...B });
        box(HS * 0.75, 0.012, 0.14, team, x, TOP + 0.212, z, { dirt: 0, cast: false, ...B });            // the colony's stripe: a live round
        void hatch;
      } else {
        // open: the hatch swung up on its back hinge, the cell a black sooty hole
        box(HS, 0.02, HS, soot, x, TOP + 0.118, z, { dirt: 0, cast: false, ...B });
        cyl(0.36, 0.02, M.plain('#050505', 1, 0), x, TOP + 0.13, z, { seg: 24, dirt: 0, cast: false, ...B });
        const hg = group(x, TOP + 0.12, z - HS / 2, 0, base), hh = new THREE.Group(); hh.rotation.x = -1.95; hg.add(hh);
        box(HS, 0.09, HS, M.paint('#666d74', { rivets: true, panelW: 128 }), 0, 0, HS / 2, { parent: hh, dirt: 0.2 });
        box(HS * 0.95, 0.012, HS * 0.6, M.plain('#2a2420', 0.95, 0), 0, -0.012, HS / 2 + 0.1, { parent: hh, dirt: 0, cast: false }); // its scorched underside
      }
      mark('cell' + i, x, TOP + 0.2, z); mark('cell' + i + 'u', x, TOP + 1.2, z);
    });
    // a small control house at the back left, its lit slit window
    box(1.3, 0.9, 1.0, armor, -2.0, 1.05, cz - 1.75, { dirt: 0.3, ...B });
    box(1.4, 0.08, 1.1, steelD, -2.0, 1.95, cz - 1.75, { dirt: 0, ...B });
    // the lattice mast at the back right: four legs, braced, a platform on top; the head turns up there
    const mx = 1.75, mz = cz - 1.45, MH = 3.0;
    for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) cyl(0.05, MH, M.steel, mx + dx * (1 - 0), 1.05, mz + dz, { seg: 8, ...B });
    for (let y = 1.4; y < 1.05 + MH; y += 0.6) for (const [w, d, dx, dz] of [[0.75, 0.04, 0, -0.35], [0.75, 0.04, 0, 0.35], [0.04, 0.75, -0.35, 0], [0.04, 0.75, 0.35, 0]]) box(w, 0.04, d, M.steel, mx + dx, y, mz + dz, { dirt: 0, ...B });
    box(1.0, 0.1, 1.0, M.grating, mx, 1.05 + MH, mz, { dirt: 0, ...B });
    headAt = [mx, 1.15 + MH, mz]; headScale = 1.0;
    // the team beacon on the control house
    sphere(0.14, glow, -1.6, 2.15, cz - 1.75, { cast: false, ...B });
  } else {
    // ------------------------------------------------------------------ C: Twin Rail
    // a round pit with a low concrete lip and sandbags at the front, a reload trolley with two spare rounds
    const wallM = M.concrete.clone(); wallM.side = THREE.DoubleSide;
    cyl(3.5, 0.14, M.concrete, 0, 0, cz, { seg: 40, ...B }); ao(0, cz, 7, 7, 0.5);
    cyl(2.75, 0.5, wallM, 0, FLOOR, cz, { seg: 40, open: true, ...B });
    { const lip = new THREE.RingGeometry(2.75, 3.05, 48); lip.rotateX(-Math.PI / 2); mesh(lip, M.concrete, 0, FLOOR + 0.5, cz, { dirt: 0, ...B }); }
    cyl(3.06, 0.14, team, 0, FLOOR + 0.36, cz, { seg: 40, open: true, dirt: 0, ...B });
    cyl(3.05, 0.5, M.concrete, 0, FLOOR, cz, { seg: 40, open: true, ...B });
    bagArc(L, 0, cz, 3.35, Math.PI * 0.12, Math.PI * 0.88, 2, { lean: 0.05, parent: base });
    const ring = new THREE.RingGeometry(1.15, 1.42, 48); ring.rotateX(-Math.PI / 2); mesh(ring, M.hazard, 0, FLOOR + 0.006, cz, { dirt: 0, cast: false, ...B });
    cyl(1.12, 0.18, M.steel, 0, FLOOR, cz, { seg: 48, dirt: 0, ...B });
    headAt = [0, FLOOR + 0.18, cz];
    // reload trolley at the back left: a cart with two spare rounds on chocks, a hand bar
    const tx = -2.35, tz = cz - 2.2, tg = group(tx, 0.14, tz, 0.6, base);
    box(2.6, 0.12, 1.0, olive, 0, 0.25, 0, { parent: tg, dirt: 0.3 });
    for (const [wx, wz] of [[-1.0, -0.5], [1.0, -0.5], [-1.0, 0.5], [1.0, 0.5]]) { const w = hcyl(0.16, 0.12, M.dark, wx, 0.16, wz, { axis: 'z', parent: tg }); void w; }
    for (const s of [-0.24, 0.24]) { const mg = new THREE.Group(); mg.position.set(0, 0.64, s); tg.add(mg); mg.scale.setScalar(0.62); buildMissile(L, mg, 'c', null); }
    box(0.06, 0.6, 0.9, M.steel, -1.35, 0.37, 0, { parent: tg });
    // fire-control cabin at the back right, a lit window, its dish repeater on the roof
    box(1.2, 1.0, 1.0, armor, 2.2, 0.14, cz - 2.05, { ry: -0.5, dirt: 0.3, ...B });
    box(1.3, 0.08, 1.1, steelD, 2.2, 1.14, cz - 2.05, { ry: -0.5, dirt: 0, ...B });
    cyl(0.05, 1.6, M.steel, 2.6, 1.2, cz - 2.3, { seg: 10, ...B });
    sphere(0.15, glow, 2.6, 2.85, cz - 2.3, { cast: false, ...B });
  }

  // ===================================================================== heads
  const turn = -ROT * (Math.PI * 2 / N);
  if (V === 'a') {
    cyl(1.0, 0.16, gunM, 0, 0, 0, { seg: 32, dirt: 0.3, ...H });
    box(1.25, 0.55, 1.25, gunM, -0.1, 0.16, 0, { dirt: 0.2, ...H });
    for (const s of [-1, 1]) box(0.9, 1.25, 0.16, armor, -0.05, 0.3, s * 0.98, { dirt: 0.2, ...H });          // yoke arms
    hcyl(0.16, 2.2, steelD, -0.05, 1.35, 0, { axis: 'z', ...H });                                             // trunnion
    const ELEV = 30 * Math.PI / 180, cr = new THREE.Group(); cr.position.set(-0.05, 1.35, 0); cr.rotation.z = ELEV; head.add(cr);
    const C = { parent: cr };
    const BL = 3.1, BX0 = -1.35, BW = 1.62, BH = 1.36, tubeR = 0.27;
    box(BL, BH, BW, M.paint('#636a62', { rivets: true, panelW: 128, panelH: 256 }), BX0 + BL / 2, -BH / 2, 0, { dirt: 0.25, ...C });
    for (const x of [BX0 + 0.3, BX0 + BL - 0.3]) box(0.12, BH + 0.08, BW + 0.08, steelD, x, -BH / 2 - 0.04, 0, { dirt: 0.1, ...C }); // end frames
    box(BL - 0.8, 0.05, 0.4, M.hazard, BX0 + BL / 2, BH / 2, 0, { dirt: 0, cast: false, ...C });                          // top walkway stripe
    sphere(0.2, M.plain('#2a2d31', 0.3, 0.6), BX0 + 0.9, BH / 2 + 0.18, 0.45, { ...C });                                // sensor ball
    cyl(0.1, 0.1, steelD, BX0 + 0.9, BH / 2, 0.45, { seg: 10, ...C });
    const tubes = [[0.33, -0.37], [0.33, 0.37], [-0.33, -0.37], [-0.33, 0.37]];
    tubes.forEach(([ty, tz], i) => {
      const full = i >= CAP - LOAD, fx = BX0 + BL;
      hcyl(tubeR + 0.05, 0.1, steelD, fx + 0.03, ty, tz, { ...C });                                            // rim
      if (full) {
        hcyl(tubeR, 0.04, capM, fx + 0.09, ty, tz, { ...C });                                                  // frangible cap
        box(0.02, tubeR * 1.7, 0.035, M.dark, fx + 0.115, ty - tubeR * 0.85, tz, { dirt: 0, ...C });
        box(0.02, 0.035, tubeR * 1.7, M.dark, fx + 0.115, ty - 0.0175, tz, { dirt: 0, ...C });
      } else {
        hcyl(tubeR, 0.04, M.plain('#060606', 1, 0), fx + 0.07, ty, tz, { ...C });                              // the open bore
        for (let k = 0; k < 5; k++) { const a = k * 1.25 + i; box(0.02, 0.08, 0.06, capM, fx + 0.09, ty + Math.sin(a) * tubeR * 0.95 - 0.04, tz + Math.cos(a) * tubeR * 0.95, { dirt: 0, ...C }); } // shreds of its cap
        box(0.02, tubeR * 2.6, tubeR * 2.6, M.plain('#1a1714', 0.95, 0), fx - 0.002, ty - tubeR * 1.3, tz, { dirt: 0, cast: false, ...C }); // soot round it
      }
      // status lamps on both sides, green for a round in the tube, red for empty
      for (const s of [-1, 1]) box(0.12, 0.1, 0.03, full ? green : red, BX0 + 0.75 + i * 0.22, -BH * 0.35, s * (BW / 2 + 0.015), { dirt: 0, cast: false, ...C });
      mark('m' + i, fx + 0.12, ty, tz, cr); mark('m' + i + 'f', fx + 1.12, ty, tz, cr); mark('m' + i + 'b', BX0 - 0.05, ty, tz, cr);
    });
    // rear: exhaust shutters
    tubes.forEach(([ty, tz]) => hcyl(tubeR * 0.9, 0.05, M.grille('#2b2f33'), BX0 - 0.02, ty, tz, { ...C }));
  } else if (V === 'b') {
    // the search-and-track array on its slewing ring: a broad flat panel tilted back, a small tracking dish beside it
    cyl(0.48, 0.14, gunM, 0, 0, 0, { seg: 24, dirt: 0.2, ...H });
    box(0.7, 0.55, 0.8, armor, -0.1, 0.14, 0, { dirt: 0.2, ...H });
    const pg = new THREE.Group(); pg.position.set(0.25, 0.95, 0); pg.rotation.z = -0.38; head.add(pg);
    box(0.16, 1.25, 1.75, M.paint('#5b6168', { rivets: false }), 0, -0.6, 0, { parent: pg, dirt: 0.15 });
    box(0.03, 1.1, 1.6, M.grille('#2f353b'), 0.095, -0.55, 0, { parent: pg, dirt: 0 });                // the radiating face
    for (let k = 0; k < 6; k++) box(0.012, 1.08, 0.02, M.plain('#8f969c', 0.5, 0.5), 0.11, -0.54, -0.75 + k * 0.3, { parent: pg, dirt: 0, cast: false });
    box(0.05, 0.05, 1.6, M.emit('#ffb347', 2.2), -0.05, 0.08, 0, { parent: pg, dirt: 0, cast: false });  // aircraft warning strip
    const dg = new THREE.Group(); dg.position.set(-0.25, 0.75, 0.75); head.add(dg);
    const dish = new THREE.SphereGeometry(0.38, 20, 8, 0, Math.PI * 2, 0, 0.95); dish.translate(0, -0.38, 0);
    const dm = mesh(dish, M.paint('#d6d2c6', { rivets: false }), 0, 0, 0, { rz: -1.25, dirt: 0, parent: dg }); dm.material.side = THREE.DoubleSide;
    cyl(0.03, 0.4, M.steel, 0.15, 0, 0, { seg: 6, parent: dg, rz: -1.57 });
    cyl(0.05, 0.6, M.steel, -0.25, 0.14, 0.75, { seg: 8, ...H });
    headScale = 1.0;
  } else {
    // C: pedestal, the trunnion housing with the tracking dish on top, a launch rail each side carrying a round
    cyl(1.0, 0.16, gunM, 0, 0, 0, { seg: 32, dirt: 0.3, ...H });
    cyl(0.5, 0.95, gunM, 0, 0.16, 0, { seg: 24, dirt: 0.2, ...H });
    box(1.1, 0.75, 1.0, armor, -0.05, 1.0, 0, { dirt: 0.2, ...H });
    hcyl(0.13, 2.6, steelD, 0, 1.4, 0, { axis: 'z', ...H });
    const ELEV = 26 * Math.PI / 180;
    [-1, 1].forEach((s, i) => {
      const ag = new THREE.Group(); ag.position.set(0, 1.4, s * 1.18); ag.rotation.z = ELEV; head.add(ag);
      const A = { parent: ag };
      box(0.7, 0.6, 0.14, armor, 0.05, -0.38, 0, { dirt: 0.2, ...A });                          // arm plate on the trunnion
      box(3.3, 0.12, 0.2, M.paint('#3f454b', { rivets: false }), 0.35, 0.2, 0, { dirt: 0.1, ...A }); // the rail
      for (const x of [-0.9, 0.6, 1.7]) box(0.14, 0.2, 0.14, steelD, x, 0.1, 0, { dirt: 0, ...A });
      box(0.16, 0.05, 0.06, M.hazard, 1.95, 0.32, 0, { dirt: 0, cast: false, ...A });
      const full = i >= CAP - LOAD;
      if (full) { const mg = new THREE.Group(); mg.position.set(0.3, 0.6, 0); ag.add(mg); buildMissile(L, mg, 'c', null); }
      else for (const x of [-0.9, 0.6]) box(0.24, 0.1, 0.12, M.steel, x, 0.36, 0, { dirt: 0, ...A });  // the empty launch shoes
      box(0.14, 0.1, 0.03, full ? green : red, -0.6, -0.15, s * 0.085, { dirt: 0, cast: false, ...A });
      mark('m' + i, 0.3 + 2.3, 0.6, 0, ag); mark('m' + i + 'f', 0.3 + 3.3, 0.6, 0, ag); mark('m' + i + 'b', 0.3 - 2.1, 0.6, 0, ag);
    });
    // the tracking dish on top of the housing, looking where the rails point
    const dg = new THREE.Group(); dg.position.set(0.2, 1.95, 0); dg.rotation.z = ELEV; head.add(dg);
    const dish = new THREE.SphereGeometry(0.78, 28, 10, 0, Math.PI * 2, 0, 0.85); dish.translate(0, -0.78, 0);
    const dm = mesh(dish, M.paint('#d9d5ca', { rivets: false }), 0.25, 0.05, 0, { rz: -Math.PI / 2, dirt: 0, parent: dg }); dm.material.side = THREE.DoubleSide;
    box(0.35, 0.35, 0.35, steelD, -0.05, -0.18, 0, { parent: dg, dirt: 0 });
    for (const a of [0, 2.1, 4.2]) { const st = cyl(0.02, 0.75, M.steel, 0.25, 0.05 + Math.cos(a) * 0.42, Math.sin(a) * 0.42, { seg: 6, parent: dg }); st.rotation.z = -Math.PI / 2 + 0.5 * Math.cos(a) * 0; }
    sphere(0.07, M.plain('#2b2b2b', 0.5, 0.3), 0.95, 0.05, 0, { parent: dg });
    for (const s of [-1, 1]) box(0.4, 0.08, 0.3, steelD, -0.35, 0.85, s * 0.65, { dirt: 0, ...H });    // crew step plates
  }
  head.position.set(...headAt); head.scale.setScalar(headScale); head.rotation.y = turn;
  mark('pivot', 0, 0, 0, head);

  if (isBase) {
    head.visible = false;
    pointLight(TEAM, 3, 0, 1.2, cz + 2.4, 3);
    // ---- power: a team strip, a transformer cabled in, a junction box, a floodlight (as the Flak Gun's)
    const P = power(L), nc = { dirt: 0, cast: false };
    const NB = L.TOD === 'night' ? 2.2 : L.TOD === 'evening' ? 1.6 : 1;
    const ux = -3.65, uz = 3.55;
    box(1.2, 0.03, 1.0, P.dark, ux, 0, uz, nc);
    P.transformer(ux, uz, 0); ao(ux, uz, 1.0, 0.8, 0.35);
    P.conduit([[ux + 0.45, 0.3, uz - 0.15], [-3.0, 0.3, uz - 0.15], [-2.8, 0.06, 2.6]], 0.05);
    if (!DOWN) {
      P.junction(3.55, 3.55, 0); P.beacon(3.55, 0.82, 3.55, '#ffb347');
      const x = 3.8, z = -3.8, h = 2.3, ry = -0.75;
      cyl(0.04, h, P.steelD, x, 0, z, { seg: 10, dirt: 0.2 }); ao(x, z, 0.4, 0.4, 0.3);
      const g = group(x, h, z, ry), t = new THREE.Group(); t.rotation.x = 0.2; g.add(t);
      box(0.4, 0.25, 0.18, P.steel, 0, -0.125, 0.03, { parent: t, dirt: 0 }); box(0.34, 0.19, 0.03, P.white, 0, -0.095, 0.13, { parent: t, ...nc });
      pointLight('#fff1d6', 4 * NB, x + Math.sin(ry) * 1.6, h - 0.8, z + Math.cos(ry) * 1.6, 5);
      if (V === 'a') P.windows(0.42, 0.14, 2.3, 1.3, cz + 1.8, -0.785, 2);
      if (V === 'b') P.windows(0.9, 0.16, -2.0, 1.6, cz - 1.24, 0, 3);
      if (V === 'c') P.windows(0.7, 0.18, 2.47, 0.75, cz - 1.62, -0.5, 3);
    } else {
      // ---- battle damage: the floodlight down, burn marks, cracked concrete thrown about, the beacon dark
      const x = 3.6, z = -3.6; const pole = cyl(0.04, 2.3, P.steelD, x, 0, z, { seg: 10, dirt: 0.2 }); pole.rotation.z = 1.35; pole.position.set(x - 0.2, 0.08, z + 0.1);
      P.junction(3.55, 3.55, 0.4);
      scorch(3.9, 1.6, 1.1, 0.02, 0.85); scorch(-3.8, -1.2, 0.9, 0.02, 0.8); scorch(0.6, 4.1, 1.0, 0.02, 0.85);
      const top = V === 'b' ? 1.08 : V === 'a' ? 0.77 : FLOOR + 0.02;
      const spots = V === 'a' ? [[1.8, cz + 1.9, 1.2], [-2.1, cz + 0.6, 0.9], [1.9, cz - 1.0, 0.8]] : V === 'b' ? [[1.3, cz + 1.9, 1.1], [-2.3, cz + 1.9, 0.8], [0.9, cz - 0.4, 0.9]] : [[1.9, cz + 1.1, 0.9], [-1.7, cz + 1.4, 0.8], [0.4, cz - 2.0, 0.7]];
      for (const [x, z, r] of spots) scorch(x, z, r, top, 0.9);
      rubble(2.2, cz + 2.6, 0.9, 9); rubble(-2.6, cz + 2.4, 0.7, 6); rubble(0.6, cz + 3.6, 0.5, 4, M.steel);
      // a breach knocked in the front of the wall/skirt: dark gap + slabs tipped out
      box(1.3, 0.9, 0.5, soot, 1.4, 0, cz + 2.75, { ry: -0.6, dirt: 0, cast: false });
      for (let k = 0; k < 3; k++) { const s = box(0.9, 0.16, 0.6, M.rough('#9b9384'), 1.2 + k * 0.5, 0.05, cz + 3.4 + k * 0.2, { ry: -0.4 + k * 0.5, dirt: 0.5 }); s.rotation.x = 0.25 * (k - 1); s.rotation.z = 0.3; }
      // twisted debris where the magazine / mast / trolley stood
      if (V === 'b') { for (let k = 0; k < 3; k++) { const bm = box(1.4, 0.05, 0.05, M.steel, 1.2 + k * 0.3, 1.2 + k * 0.1, cz - 0.6 + k * 0.25, { ry: k * 0.9 }); bm.rotation.z = 0.4 - k * 0.3; } }
      else { for (let k = 0; k < 4; k++) { const bm = box(0.9, 0.05, 0.05, M.steel, -1.4 + k * 0.3, top + 0.05, cz + 1.0 + k * 0.15, { ry: k * 0.9 }); bm.rotation.z = 0.25 - k * 0.15; } }
    }
  } else {
    base.visible = false; L.hidePad(); L.getRoot().traverse((o) => { if (o.userData.decal) o.visible = false; });
  }
  void sand; void team;
}

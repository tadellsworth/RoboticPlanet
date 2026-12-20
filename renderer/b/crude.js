// Design options (A/B/C, ?v=a|b|c) for the small things js/render.js still draws in code. Most are seen straight down
// like the robots and the map tiles (orthographic, image top = -z, sun from the upper left); `W` (and `H`) world units
// across the frame; 10 units is one map tile, a car's frame, a robot's frame.
//   item=tun   road and rail tunnels through rock (drawCrossing, drawRailTunnel): kind=road|rail,
//              p=strip-ew|strip-es|strip-esw|strip-x|strip-e (road: the bore's lid over the tile, arms as named, the
//              game turns them), portal-n|e|s|w (the mouth on the rock tile, the open ground on that side), vent (rail)
//   item=rwy   the Airfield's runway (drawRunway): p=end|aim|mid, one tile each, along +x (the game turns them)
//   item=missile  the Silo's missile in flight (drawMissiles; the ART.missile hook), nose +x;  p=flame its exhaust alone
//   item=bomb  p=bomb|napalm|shell, nose +x
//   item=crate a loot crate (drawCrate), seen from 70 degrees like the scrap; its goods mark in the `team` pass
//   item=cargo g=<good> one cell of a truck's or wagon's loose load (drawTruckCargo), W=3
//   item=feed  p=belt|pipe a feed link's span (drawFeedLink) along +x, W=5 H=2.5; f=0..3 the belt's frames
//   item=armor p=loco|wagon (the plates over a freight car, in its 10-unit frame), p=gun-pulse|gun-flak|gun-base
//              (the guns' heads, barrel +x, and the ring they turn on)
// Glowing parts (lamps, lights) go in the glow pass; fin.py --glowlayer makes the game's additive night layer from it.
const P = new URLSearchParams(location.search);
const ITEM = P.get('item') || 'missile', V = P.get('v') || 'a', PART = P.get('p') || '', KIND = P.get('kind') || 'road';
const GOOD = P.get('g') || 'ore', F = +(P.get('f') || 0);
const DEFW = { tun: 10, rwy: 10, missile: 10, bomb: 5, crate: 3, cargo: 3, feed: 5, armor: 10 };
const W = +(P.get('W') || DEFW[ITEM] || 10), H = +(P.get('H') || (ITEM === 'feed' ? 2.5 : W));
export const config = { pad: false, size: 512, w: W >= H ? 512 : Math.round(512 * W / H), h: H >= W ? 512 : Math.round(512 * H / W) };
const GC = { fiber: '#3fd8a6', stone: '#c9c1b4', ore: '#ff8a3d', crystal: '#b98cff', alloy: '#8ec3e6', chip: '#c8f05a', crude: '#b08a6e', fuel: '#ff5c8a', cement: '#a9b4c2', asphalt: '#6b7280', ammo: '#e8c39e', warhead: '#ffcf4a', uranium: '#9dff3a', fissile: '#e6ff4a' };

let LL = null;
export default function (L) {
  LL = L;
  const { box, cyl, hcyl, mesh, sphere, group, M, THREE, TEAM } = L;
  L.seed(5150 + ITEM.length * 97 + V.charCodeAt(0) * 13 + PART.length * 7 + GOOD.length * 3);
  const R = (a, b) => a + (b - a) * L.rnd(), root = L.getRoot();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // ---- cameras
  function topCam() {
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 200);
    cam.position.set(0, 60, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  }
  function slantCam(deg = 70) {
    const el = deg * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 400);
    cam.position.set(0, Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
  }
  const tone = (k = 0.62) => L.getScene().traverse((o) => { if (o.isDirectionalLight) o.intensity *= k; if (o.isHemisphereLight) o.intensity *= 0.75; });
  const shadowTight = (r = W) => L.getScene().traverse((o) => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); } });
  function catcher(op = 0.42) { const g = new THREE.PlaneGeometry(80, 80); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: op })); m.receiveShadow = true; m.position.y = 0.002; root.add(m); }
  // ---- materials
  const tex = (n, draw) => L.canvasTex(n, draw);
  const std = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)); m.envMapIntensity = o.env ?? 0.5; return m; };
  const conc = (hex = '#a39c90') => M.rough(hex);
  const asphaltM = (hex = '#2f3236') => std({ map: tex(512, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); L.speckle(g, n, 26000, 0.35); L.blotches(g, n, 50, 10, 60, 0.12); L.blotches(g, n, 30, 10, 40, 0.05, '255,255,255'); }), roughness: 0.92, metalness: 0 });
  const paintLine = (hex = '#e9ebe6') => std({ map: tex(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); L.speckle(g, n, 5000, 0.3); L.blotches(g, n, 30, 6, 30, 0.18); }), roughness: 0.7, metalness: 0 });
  const teamM = M.paint(TEAM, { rivets: false }), teamGlow = M.emit(TEAM, 1.4);
  const amberLamp = M.emit('#ffc878', 2.4), whiteLamp = M.emit('#fff4dc', 2.6);
  // a box from (x0, z0) to (x1, z1), top at y
  const slab = (x0, z0, x1, z1, y0, h, mat, o = {}) => box(Math.abs(x1 - x0), h, Math.abs(z1 - z0), mat, (x0 + x1) / 2, y0, (z0 + z1) / 2, o);

  // ======================================================================== tunnels
  if (ITEM === 'tun') {
    topCam(); shadowTight(8);
    const rail = KIND === 'rail', BW = rail ? 3.1 : 2.8;               // half-width of the bore band (the game's 20 / 18 of 32)
    const ARMS = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] };
    const arms = PART.startsWith('strip-') ? (PART === 'strip-x' ? 'nesw' : PART.slice(6)) : '';
    // the band of the bore: the middle square and a rect to each arm's edge (as the code's shape())
    const band = (hw, fn, inner = hw) => { fn(-inner, -inner, inner, inner, null); for (const a of arms) { const [dx, dz] = ARMS[a]; fn(dx > 0 ? inner : dx < 0 ? -5 : -hw, dz > 0 ? inner : dz < 0 ? -5 : -hw, dx > 0 ? 5 : dx < 0 ? -inner : hw, dz > 0 ? 5 : dz < 0 ? -inner : hw, a); } };
    const lidM = V === 'a' ? conc('#8c867c') : V === 'c' ? conc('#827d74') : null;
    const groutM = M.plain('#2a2622', 0.95, 0), gravelM = conc('#6d655b');
    const road = asphaltM('#2b2d31'), yellow = paintLine('#d9b23a'), white = paintLine('#e6e6e0');
    if (PART.startsWith('strip-')) {
      if (V === 'a') {
        // Cut-and-cover: a concrete lid flush with the rock, laid in slabs with dark joints; a gravel verge either side;
        // vent grilles and amber lamp housings along the middle (lit at night)
        band(BW + 0.35, (a, b, c, d) => slab(a, b, c, d, 0, 0.06, gravelM, { dirt: 0 }));
        band(BW, (a, b, c, d) => slab(a, b, c, d, 0, 0.16, lidM, { dirt: 0.15, dirtH: 0.2 }));
        for (const a of arms) { const [dx, dz] = ARMS[a]; for (const t of [1.25, 2.5, 3.75]) { if (dx) slab(dx * t - 0.04, -BW, dx * t + 0.04, BW, 0.16, 0.005, groutM, { dirt: 0, cast: false }); else slab(-BW, dz * t - 0.04, BW, dz * t + 0.04, 0.16, 0.005, groutM, { dirt: 0, cast: false }); } }
        slab(-0.7, -0.45, 0.7, 0.45, 0.16, 0.06, M.grille('#4a4d50'), { dirt: 0 });
        for (const a of arms) { const [dx, dz] = ARMS[a]; const x = dx * 3.1, z = dz * 3.1; box(0.5, 0.12, 0.5, M.plain('#3a3c3f', 0.6, 0.5), x, 0.16, z, { dirt: 0 }); box(0.26, 0.06, 0.26, amberLamp, x, 0.28, z, { cast: false, dirt: 0 }); }
      } else if (V === 'b') {
        // Bored through: the rock left whole over it, the route read only from a pale shotcrete seam each side and a
        // round light well every tile, its grating lit from below at night
        const seam = conc('#bdb5a6');
        // seams: along each arm's two sides, and round the middle where no arm leaves
        const edges = [];
        for (const a of 'nesw') { const [dx, dz] = ARMS[a]; if (!arms.includes(a)) { if (dx) edges.push([dx * BW, -BW, dx * BW, BW]); else edges.push([-BW, dz * BW, BW, dz * BW]); } else { if (dx) { edges.push([dx > 0 ? BW : -5, -BW, dx > 0 ? 5 : -BW, -BW]); edges.push([dx > 0 ? BW : -5, BW, dx > 0 ? 5 : -BW, BW]); } else { edges.push([-BW, dz > 0 ? BW : -5, -BW, dz > 0 ? 5 : -BW]); edges.push([BW, dz > 0 ? BW : -5, BW, dz > 0 ? 5 : -BW]); } } }
        for (const [x0, z0, x1, z1] of edges) slab(Math.min(x0, x1) - 0.07, Math.min(z0, z1) - 0.07, Math.max(x0, x1) + 0.07, Math.max(z0, z1) + 0.07, 0, 0.05, seam, { dirt: 0, cast: false });
        cyl(1.05, 0.28, conc('#a9a194'), 0, 0, 0, { seg: 32, dirt: 0.3 });
        cyl(0.82, 0.02, M.plain('#140f0c', 0.9, 0), 0, 0.24, 0, { seg: 32, dirt: 0 });
        cyl(0.5, 0.02, amberLamp, 0, 0.265, 0, { seg: 24, cast: false, dirt: 0 });
        for (let k = -3; k <= 3; k++) box(0.06, 0.05, 1.6 * Math.sqrt(1 - (k / 3.6) ** 2), M.plain('#5d6064', 0.5, 0.7), k * 0.22, 0.29, 0, { dirt: 0 });
        box(1.6, 0.04, 0.06, M.plain('#5d6064', 0.5, 0.7), 0, 0.3, 0, { dirt: 0 });
      } else {
        // Covered way: a ribbed concrete roof over the road with skylight slots in it, the lane line and the lit
        // tunnel showing through them
        band(BW + 0.2, (a, b, c, d) => slab(a, b, c, d, -0.9, 0.02, road, { dirt: 0, cast: false }));
        const slots = [];
        for (const a of arms) { const [dx, dz] = ARMS[a]; for (const t of [4.0]) slots.push([dx * t, dz * t, !!dx]); }
        if (!arms.length || arms.length === 2 && (arms === 'ew' || arms === 'ns')) {} // (middle stays roofed)
        // roof: the band minus the slots, built as boxes between them
        band(BW + 0.2, (a, b, c, d, arm) => {
          const along = arm === 'e' || arm === 'w' ? 'x' : arm ? 'z' : 'c';
          const cut = slots.filter(([x, z, ew]) => along === 'x' ? ew && x > a && x < c : along === 'z' ? !ew && z > b && z < d : false).map(([x, z, ew]) => (ew ? x : z)).sort((p, q) => p - q);
          let s0 = along === 'z' ? b : a; const s1 = along === 'z' ? d : c;
          for (const m of [...cut, null]) {
            const e = m === null ? s1 : m - 0.45;
            if (e > s0 + 0.01) { if (along === 'z') slab(a, s0, c, e, 0, 0.24, lidM, { dirt: 0.2, dirtH: 0.24 }); else slab(s0, b, e, d, 0, 0.24, lidM, { dirt: 0.2, dirtH: 0.24 }); }
            if (m !== null) s0 = m + 0.45;
          }
        });
        for (const [x, z, ew] of slots) {
          if (ew) { slab(x - 0.45, -0.07, x + 0.45, 0.07, -0.88, 0.01, yellow, { dirt: 0, cast: false }); slab(x - 0.45, -BW - 0.2, x + 0.45, -BW + 0.15, -0.88, 0.03, M.emit('#ffd08a', 0.9), { cast: false, dirt: 0 }); }
          else { slab(-0.07, z - 0.45, 0.07, z + 0.45, -0.88, 0.01, yellow, { dirt: 0, cast: false }); slab(-BW - 0.2, z - 0.45, -BW + 0.15, z + 0.45, -0.88, 0.03, M.emit('#ffd08a', 0.9), { cast: false, dirt: 0 }); }
        }
        // ribs across the roof
        for (const a of arms) { const [dx, dz] = ARMS[a]; for (const t of [1.25, 3.75]) { if (dx) slab(dx * t - 0.12, -BW - 0.25, dx * t + 0.12, BW + 0.25, 0.24, 0.1, conc('#8e887e'), { dirt: 0 }); else slab(-BW - 0.25, dz * t - 0.12, BW + 0.25, dz * t + 0.12, 0.24, 0.1, conc('#8e887e'), { dirt: 0 }); } }
        box(0.7, 0.14, 0.7, M.grille('#45484b'), 0, 0.24, 0, { dirt: 0 });
      }
    } else if (PART === 'vent') {
      // a rail tunnel's vent-shaft cap, every fifth tile (railVent): W=4 for a small sprite
      if (V === 'a') { box(2.2, 0.5, 2.2, conc('#b5ad9f'), 0, 0, 0, { dirtH: 0.5 }); box(1.4, 0.06, 1.4, M.grille('#3e3933'), 0, 0.5, 0, { dirt: 0 }); box(0.3, 0.12, 0.3, amberLamp, 0.85, 0.5, -0.85, { cast: false, dirt: 0 }); }
      else if (V === 'b') { cyl(1.1, 0.3, conc('#a9a194'), 0, 0, 0, { seg: 32 }); cyl(0.85, 0.02, M.plain('#140f0c', 0.9, 0), 0, 0.26, 0, { seg: 32, dirt: 0 }); cyl(0.5, 0.02, amberLamp, 0, 0.285, 0, { seg: 24, cast: false, dirt: 0 }); for (let k = -3; k <= 3; k++) box(0.06, 0.05, 1.65 * Math.sqrt(1 - (k / 3.6) ** 2), M.plain('#5d6064', 0.5, 0.7), k * 0.23, 0.31, 0, { dirt: 0 }); }
      else { box(2.6, 0.4, 1.4, conc('#9b968c'), 0, 0, 0); box(2.0, 0.42, 0.7, M.plain('#2a2d31', 0.5, 0.5), 0, 0, 0, { dirt: 0 }); box(1.9, 0.02, 0.6, M.emit('#ffd08a', 0.8), 0, 0.41, 0, { cast: false, dirt: 0 }); for (let k = -3; k <= 3; k++) box(0.05, 0.06, 0.7, M.plain('#5d6064', 0.5, 0.7), k * 0.28, 0.42, 0, { dirt: 0 }); }
      catcher(0.4);
    } else if (PART.startsWith('portal-')) {
      // The mouth on the rock tile, facing its open side: built facing +x (east), then turned
      const dir = PART.slice(7), g = group(0, 0, 0, { e: 0, n: Math.PI / 2, w: Math.PI, s: -Math.PI / 2 }[dir]);
      const O = (o = {}) => Object.assign({ parent: g }, o);
      const gslab = (x0, z0, x1, z1, y0, h, mat, o = {}) => box(Math.abs(x1 - x0), h, Math.abs(z1 - z0), mat, (x0 + x1) / 2, y0, (z0 + z1) / 2, O(o));
      const HW2 = rail ? 3.4 : 3.1, X0 = 1.2;                          // the mouth's half-width; the headwall's back
      // the way out: road or track from the headwall to the tile's edge, and a little of the dark bore behind it
      gslab(X0 - 1.0, -HW2 + 0.3, 5, HW2 - 0.3, 0, 0.03, gravelM, { dirt: 0, cast: false });
      if (rail) {
        gslab(X0 - 0.6, -2.2, 5, 2.2, 0.03, 0.2, conc('#5e5850'), { dirt: 0, cast: false });
        for (let x = X0 - 0.3; x < 5; x += 0.62) gslab(x - 0.14, -2.0, x + 0.14, 2.0, 0.23, 0.1, M.plain('#4b3b2d', 0.9, 0), { dirt: 0 });
        for (const z of [-1.7, 1.7]) gslab(X0 - 0.6, z - 0.1, 5, z + 0.1, 0.33, 0.14, M.plain('#cfd3d6', 0.28, 0.95), { dirt: 0 });
      } else {
        gslab(X0 - 0.6, -2.5, 5, 2.5, 0.03, 0.03, road, { dirt: 0, cast: false });
        for (let x = X0 + 0.2; x < 5; x += 1.25) gslab(x, -0.07, x + 0.6, 0.07, 0.065, 0.005, white, { dirt: 0, cast: false });
        for (const z of [-2.25, 2.25]) gslab(X0 - 0.6, z - 0.06, 5, z + 0.06, 0.065, 0.005, white, { dirt: 0, cast: false });
      }
      gslab(-5, -HW2 + 0.2, X0 - 0.2, HW2 - 0.2, 0.03, 0.01, M.plain('#0b0807', 0.95, 0), { dirt: 0, cast: false });   // the bore's dark (under the lid)
      if (V === 'a') {
        // a concrete headwall over the mouth, hazard chevrons on its face-top, two lamps; angled wing walls; the lid
        gslab(X0 - 1.0, -HW2 - 0.9, X0, HW2 + 0.9, 0, 1.5, conc('#b4ac9f'), { dirtH: 1.2 });
        gslab(X0 - 0.25, -HW2 + 0.2, X0, HW2 - 0.2, 1.5, 0.08, M.hazard, { dirt: 0 });
        for (const s of [-1, 1]) { const w = mesh(new THREE.BoxGeometry(2.6, 1.1, 0.45).translate(1.3, 0.55, 0), conc('#aaa295'), X0 - 0.2, 0, s * (HW2 + 0.6), O({ dirtH: 0.8 })); w.rotation.y = -s * 0.5; }
        for (const s of [-1, 1]) { box(0.36, 0.3, 0.36, M.plain('#2d2f33', 0.5, 0.5), X0 - 0.55, 1.5, s * (HW2 - 0.6), O({ dirt: 0 })); box(0.22, 0.1, 0.22, amberLamp, X0 - 0.55, 1.8, s * (HW2 - 0.6), O({ cast: false, dirt: 0 })); }
        gslab(-5, -HW2 - 0.1, X0 - 1.0, HW2 + 0.1, 0, 0.18, conc('#8c867c'), { dirt: 0.1 });
      } else if (V === 'b') {
        // a rock-cut mouth: the rock face broken back in a ragged bowl, steel arch ribs stepping out of it, one lamp
        const rockM = conc('#6f6a63');
        for (let k = 0; k < 26; k++) { const a = R(-1.4, 1.4), r = R(HW2 + 0.6, HW2 + 1.8), x = X0 - 0.8 + Math.cos(a) * 0.9 - R(0, 1.2), z = Math.sin(a) * r; const s = R(0.35, 0.8); const geo = new THREE.DodecahedronGeometry(s, 1); geo.scale(1, R(0.6, 1.2), 1); mesh(geo, rockM, x, s * 0.5, z, O({ dirt: 0.3, dirtH: s })); }
        for (const x of [X0 - 1.6, X0 - 0.9, X0 - 0.2]) { const geo = new THREE.TorusGeometry(HW2 - 0.1, 0.16, 6, 24, Math.PI); geo.rotateY(Math.PI / 2); mesh(geo, M.paint('#5a5f66', { rivets: false }), x, 0, 0, O({ dirt: 0.3 })); }
        gslab(-5, -HW2 - 0.4, X0 - 1.6, HW2 + 0.4, 0, 0.7, rockM, { dirt: 0.3 });
        box(0.3, 0.2, 0.3, amberLamp, X0 - 0.2, HW2 + 0.1, 0, O({ cast: false, dirt: 0 }));
      } else {
        // a steel portal frame: two square columns and a box-truss beam with a green tunnel board and lamp bar
        const steelP = M.paint('#5b6168', { rivets: false });
        gslab(-5, -HW2 - 0.3, X0 - 0.6, HW2 + 0.3, 0, 0.4, conc('#827d74'), { dirt: 0.1 });
        for (const s of [-1, 1]) { gslab(X0 - 1.4, s * HW2 - 0.35, X0 - 0.2, s * HW2 + 0.35, 0, 0.9, conc('#a39c90')); gslab(X0 - 1.05, s * HW2 - 0.3, X0 - 0.55, s * HW2 + 0.3, 0.9, 1.9, steelP); }
        gslab(X0 - 1.15, -HW2 - 0.35, X0 - 0.45, HW2 + 0.35, 2.8, 0.45, steelP, { dirt: 0 });
        gslab(X0 - 0.5, -1.7, X0 - 0.38, 1.7, 2.4, 0.9, M.plain('#1f6b3e', 0.55, 0.1), { dirt: 0 });
        gslab(X0 - 0.37, -1.4, X0 - 0.35, 1.4, 2.85, 0.1, M.plain('#f0f0ea', 0.5, 0), { dirt: 0, cast: false });
        gslab(X0 - 1.0, -HW2 + 0.2, X0 - 0.6, HW2 - 0.2, 3.25, 0.06, M.emit('#ffd08a', 1.6), { cast: false, dirt: 0 });
        for (const s of [-1, 1]) for (let k = 0; k < 4; k++) L.beam([X0 - 1.6 - k * 0.9, 0.4, s * (HW2 + 0.2)], [X0 - 1.6 - k * 0.9, 0.4, s * (HW2 + 0.2)], 0.2, 0.2, steelP);
      }
      catcher(0.45);
    }
    return;
  }

  // ======================================================================== runway
  if (ITEM === 'rwy') {
    topCam(); shadowTight(8);
    const HW = 4.2;                                                   // the strip's half-width (0.84 of a tile)
    const lightFix = (x, z) => { cyl(0.16, 0.12, M.plain('#2b2d30', 0.5, 0.6), x, 0, z, { seg: 12, dirt: 0 }); cyl(0.08, 0.04, M.plain('#d9d4c4', 0.2, 0.1), x, 0.12, z, { seg: 10, dirt: 0, cast: false }); };
    let surf, paint;
    if (V === 'a') {
      // Asphalt airstrip: dark grooved asphalt, crisp white markings, rubber at the touchdown zones, inset edge lights
      surf = std({ map: tex(512, (g, n) => { g.fillStyle = '#303338'; g.fillRect(0, 0, n, n); L.speckle(g, n, 30000, 0.35); L.blotches(g, n, 40, 10, 70, 0.12); for (let x = 0; x < n; x += 6) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 1.5, n); } }), roughness: 0.9, metalness: 0 });
      paint = paintLine('#ecede8');
      slab(-5, -HW - 0.4, 5, HW + 0.4, 0, 0.02, conc('#8f8676'), { dirt: 0 });
      slab(-5, -HW, 5, HW, 0.02, 0.04, surf, { dirt: 0 });
      for (const s of [-1, 1]) slab(-5, s * (HW - 0.4) - 0.12, 5, s * (HW - 0.4) + 0.12, 0.06, 0.004, paint, { dirt: 0, cast: false });
      if (PART === 'end') { for (let k = -3; k <= 3; k++) if (k) slab(-4.0, k * 1.0 - 0.3, -1.6, k * 1.0 + 0.3, 0.06, 0.004, paint, { dirt: 0, cast: false }); slab(-4.9, -HW + 0.2, -4.5, HW - 0.2, 0.06, 0.004, paint, { dirt: 0, cast: false }); }
      if (PART === 'aim') { for (const s of [-1, 1]) slab(-2.0, s * 1.7 - 0.5, 1.0, s * 1.7 + 0.5, 0.06, 0.004, paint, { dirt: 0, cast: false }); }
      if (PART !== 'end') for (const x of [-4.5, 0.5]) slab(x, -0.1, x + 2.4, 0.1, 0.06, 0.004, paint, { dirt: 0, cast: false });
      if (PART !== 'mid') for (const s of [-0.9, 0.9]) slab(-3, s - 0.5, 4.5, s + 0.5, 0.061, 0.002, std({ color: '#121314', transparent: true, opacity: 0.4, roughness: 0.95 }), { dirt: 0, cast: false });
      for (const x of [-5, 0, 5]) for (const s of [-1, 1]) lightFix(x, s * (HW + 0.15));
    } else if (V === 'b') {
      // Concrete slab runway: pale panels with tar-sealed joints, worn markings, a gravel shoulder and light posts
      surf = conc('#9d968a');
      paint = paintLine('#f1efe8');
      slab(-5, -5, 5, 5, 0, 0.02, conc('#8b8170'), { dirt: 0 });
      slab(-5, -HW, 5, HW, 0.02, 0.06, surf, { dirt: 0.05 });
      for (const x of [-5, -2.5, 0, 2.5]) slab(x - 0.03, -HW, x + 0.03, HW, 0.08, 0.004, M.plain('#2a2724', 0.95, 0), { dirt: 0, cast: false });
      for (const z of [-HW / 2, 0, HW / 2]) slab(-5, z - 0.03, 5, z + 0.03, 0.08, 0.004, M.plain('#2a2724', 0.95, 0), { dirt: 0, cast: false });
      if (PART === 'end') { for (let k = -3; k <= 3; k++) if (k) slab(-4.2, k * 1.0 - 0.32, -1.4, k * 1.0 + 0.32, 0.081, 0.004, paint, { dirt: 0, cast: false }); for (let z = -3.6; z <= 3.6; z += 1.2) slab(-4.9, z - 0.35, -4.5, z + 0.35, 0.081, 0.004, M.paint('#d2a326', { rivets: false }), { dirt: 0, cast: false }); }
      if (PART === 'aim') for (const s of [-1, 1]) slab(-2.0, s * 1.7 - 0.5, 1.0, s * 1.7 + 0.5, 0.081, 0.004, paint, { dirt: 0, cast: false });
      if (PART !== 'end') for (const x of [-4.5, 0.5]) slab(x, -0.1, x + 2.4, 0.1, 0.081, 0.004, paint, { dirt: 0, cast: false });
      for (const x of [-5, 0, 5]) for (const s of [-1, 1]) { cyl(0.12, 0.5, M.plain('#3a3c40', 0.5, 0.6), x, 0.02, s * (HW + 0.45), { seg: 10, dirt: 0 }); cyl(0.14, 0.14, M.plain('#d9d4c4', 0.2, 0.1), x, 0.52, s * (HW + 0.45), { seg: 10, dirt: 0 }); }
    } else {
      // Steel matting field strip: perforated steel planks laid over packed earth, the edges pegged, hazard-striped
      // markers and squat cone lights; markings painted on the planks
      const earth = conc('#8a7458');
      slab(-5, -5, 5, 5, 0, 0.02, earth, { dirt: 0 });
      const plank = std({ map: tex(256, (g, n) => { g.fillStyle = '#6d7176'; g.fillRect(0, 0, n, n); L.blotches(g, n, 30, 8, 40, 0.15); L.blotches(g, n, 16, 6, 24, 0.3, '120,62,26'); for (let y = 12; y < n; y += 32) for (let x = 10; x < n; x += 21) { g.fillStyle = 'rgba(20,14,10,0.9)'; g.beginPath(); g.ellipse(x + (y % 64 ? 10 : 0), y, 6, 9, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(200,205,210,0.35)'; g.lineWidth = 2; g.stroke(); } }), roughness: 0.55, metalness: 0.6 });
      for (let z = -HW; z < HW - 0.01; z += 0.84) { const off = (Math.round((z + HW) / 0.84) % 2) * 1.25; for (let x = -5 - off; x < 5; x += 2.5) { const x0 = Math.max(-5, x), x1 = Math.min(5, x + 2.5); if (x1 - x0 > 0.05) slab(x0 + 0.02, z + 0.02, x1 - 0.02, z + 0.82, 0.02, 0.05, plank, { dirt: 0.1, dirtH: 0.05 }); } }
      paint = paintLine('#f0eee2');
      if (PART === 'end') for (let k = -3; k <= 3; k++) if (k) slab(-4.0, k * 1.0 - 0.3, -2.0, k * 1.0 + 0.3, 0.071, 0.004, paint, { dirt: 0, cast: false });
      if (PART === 'aim') for (const s of [-1, 1]) slab(-2.0, s * 1.7 - 0.45, 0.8, s * 1.7 + 0.45, 0.071, 0.004, paint, { dirt: 0, cast: false });
      if (PART !== 'end') for (const x of [-4.5, 0.5]) slab(x, -0.1, x + 2.2, 0.1, 0.071, 0.004, paint, { dirt: 0, cast: false });
      for (const x of [-5, 0, 5]) for (const s of [-1, 1]) { cyl(0.28, 0.4, M.hazard, x, 0.02, s * (HW + 0.4), { seg: 14, rTop: 0.12, dirt: 0 }); }
    }
    return;
  }

  // ======================================================================== missile, bombs
  if (ITEM === 'missile' || ITEM === 'bomb') {
    topCam(); tone(0.7);
    // a body of revolution along +x from a profile [[x, r], ...]
    const lathe = (prof, mat, o = {}) => { const pts = prof.map(([x, r]) => new THREE.Vector2(Math.max(0.0001, r), x)); const g = new THREE.LatheGeometry(pts, o.seg ?? 32); g.rotateZ(-Math.PI / 2); return mesh(g, mat, 0, o.y ?? 0.8, 0, { dirt: o.dirt ?? 0, ...o }); };
    const fin = (x0, x1, span, th, mat, ang) => { const s = new THREE.Shape(); s.moveTo(x0, 0); s.lineTo(x1, 0); s.lineTo(x1 - (x1 - x0) * 0.35, span); s.lineTo(x0 - (x1 - x0) * 0.1, span); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.translate(0, 0, -th / 2); const m = mesh(g, mat, 0, 0.8, 0, { dirt: 0 }); m.rotation.x = ang; return m; };
    const flame = () => { const g = new THREE.ConeGeometry(0.32, 1.8, 16); g.rotateZ(Math.PI / 2); mesh(g, M.emit('#ffcf4a', 2.4), -4.3, 0.8, 0, { cast: false, dirt: 0 }); const g2 = new THREE.ConeGeometry(0.18, 1.0, 12); g2.rotateZ(Math.PI / 2); mesh(g2, M.emit('#fff4d0', 3), -3.8, 0.8, 0, { cast: false, dirt: 0 }); };
    if (ITEM === 'missile') {
      if (PART === 'flame') { flame(); return; }
      const nose = teamM;
      if (V === 'a') {
        // Strike missile: slim white body, the colony's nose cone, two grey bands, four clipped tail fins
        const white = M.paint('#dfe2e4', { rivets: false, panelW: 512 }), grey = M.paint('#5d636a', { rivets: false });
        lathe([[-3.3, 0], [-3.3, 0.36], [-3.1, 0.42], [2.0, 0.42], [2.2, 0.41]], white);
        lathe([[2.18, 0.41], [2.9, 0.33], [3.4, 0.18], [3.62, 0.02]], nose);
        for (const x of [-1.2, 1.4]) lathe([[x, 0.43], [x + 0.25, 0.43]], grey);
        lathe([[-3.45, 0.2], [-3.3, 0.3]], M.dark);
        for (const a of [0.785, 2.356, 3.927, 5.498]) fin(-3.2, -2.1, 0.95, 0.06, grey, a);
        for (const a of [0.785, 2.356, 3.927, 5.498]) fin(0.2, 0.9, 0.55, 0.04, white, a);
      } else if (V === 'b') {
        // Cruise missile, Garrison colours (matching the ICBM): olive drab, yellow warhead band, pop-out wings at the
        // middle, a team stripe along the spine, black ogive nose
        const olive = M.paint('#5c6142', { rivets: false, panelW: 512 }), black = M.plain('#1c1d1b', 0.7, 0.2), yel = M.paint('#d8b23a', { rivets: false });
        lathe([[-3.4, 0], [-3.4, 0.32], [-3.2, 0.4], [1.9, 0.4]], olive);
        lathe([[1.88, 0.4], [2.3, 0.4]], yel);
        lathe([[2.28, 0.4], [3.0, 0.34], [3.5, 0.18], [3.68, 0.03]], black);
        slab(-2.6, -0.08, 1.5, 0.08, 1.18, 0.05, nose, { dirt: 0 });
        const wing = new THREE.Shape(); wing.moveTo(-0.4, -2.3); wing.lineTo(0.35, -2.3); wing.lineTo(0.75, 2.3); wing.lineTo(0.0, 2.3); wing.closePath();
        const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.06, bevelEnabled: false }); wg.rotateX(Math.PI / 2); mesh(wg, olive, 0, 1.0, 0, { dirt: 0 });
        for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) fin(-3.3, -2.5, 0.7, 0.05, olive, a + 0.785);
        slab(-1.0, -0.25, -0.3, 0.25, 1.2, 0.02, M.plain('#ecebe4', 0.6, 0), { dirt: 0, cast: false });
      } else {
        // Heavy rocket: short and stout, gunmetal with a black-and-yellow checkered ring, team-painted fins, a fat
        // blunt nose and a big nozzle bell
        const gun = M.paint('#41474e', { rivets: true, panelW: 128 }), check = std({ map: tex(128, (g, n) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#141516' : '#e0b63a'; g.fillRect(x * n / 8, y * n / 4, n / 8, n / 4); } }), roughness: 0.6, metalness: 0.2 });
        lathe([[-3.0, 0.46], [-2.6, 0.5], [1.6, 0.55]], gun);
        lathe([[1.58, 0.55], [2.1, 0.55]], check);
        lathe([[2.08, 0.55], [2.7, 0.5], [3.2, 0.3], [3.35, 0.05]], M.paint('#2c3035', { rivets: false }));
        lathe([[-3.55, 0.5], [-3.0, 0.3]], M.dark, { seg: 24 });
        for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) fin(-2.9, -1.6, 1.1, 0.08, nose, a + 0.785);
      }
      return;
    }
    // bombs, napalm, shells: W=5 (half the scale): the body's middle at the origin
    const grp = root;
    if (PART === 'bomb') {
      const body = V === 'c' ? M.paint('#4c5157', { rivets: true, panelW: 128 }) : M.paint(V === 'a' ? '#3f4535' : '#2f3337', { rivets: false });
      if (V === 'a') {
        // Iron bomb: olive, a fat teardrop, the colony's band at the nose, a box tail
        lathe([[-1.5, 0.06], [-1.2, 0.3], [-0.6, 0.5], [0.6, 0.52], [1.4, 0.38], [1.9, 0.08]], body);
        lathe([[1.05, 0.48], [1.3, 0.42]], teamM);
        for (const a of [0, Math.PI / 2]) { slab(-2.15, -0.55, -1.45, 0.55, 0.8 - 0.03, 0.06, body, { dirt: 0, ry: 0 }).rotation.x = a; }
        for (const a of [0.785, 2.356, 3.927, 5.498]) fin(-2.1, -1.3, 0.55, 0.04, body, a);
      } else if (V === 'b') {
        // Retarded bomb: slim dark grey, yellow nose ring, team stripe, its four drag fins spread open
        lathe([[-1.6, 0.05], [-1.3, 0.28], [-0.9, 0.38], [1.0, 0.38], [1.7, 0.24], [2.0, 0.05]], body);
        lathe([[1.45, 0.31], [1.6, 0.28]], M.paint('#d8b23a', { rivets: false }));
        lathe([[0.1, 0.39], [0.35, 0.39]], teamM);
        for (const a of [0.785, 2.356, 3.927, 5.498]) { const m = fin(-1.6, -1.0, 0.95, 0.04, M.paint('#5d636a', { rivets: false }), a); }
      } else {
        // Cluster canister: a ribbed gunmetal cylinder split along its seam, a team band, a blunt nose
        lathe([[-1.7, 0.1], [-1.6, 0.45], [1.5, 0.45], [1.9, 0.3], [2.05, 0.05]], body);
        for (let x = -1.2; x < 1.4; x += 0.5) lathe([[x, 0.47], [x + 0.08, 0.47]], M.dark);
        lathe([[1.5, 0.46], [1.75, 0.38]], teamM);
        for (const a of [0.785, 2.356, 3.927, 5.498]) fin(-1.7, -1.1, 0.5, 0.05, body, a);
      }
    } else if (PART === 'napalm') {
      // napalm: a long unfinned tank (they tumble), rust-orange and black hazard bands
      const tankM = M.paint(V === 'a' ? '#8a5a2c' : V === 'b' ? '#6e4a2a' : '#5a3a22', { rivets: false, panelW: 512 });
      lathe([[-1.9, 0.05], [-1.7, 0.32], [-1.2, 0.42], [1.2, 0.42], [1.7, 0.32], [1.9, 0.05]], tankM);
      for (const x of (V === 'c' ? [-0.9, 0.9] : [-0.4])) lathe([[x, 0.43], [x + 0.35, 0.43]], M.hazard);
      if (V !== 'a') slab(-0.6, -0.12, 0.6, 0.12, 1.22, 0.06, M.plain('#2a2b2c', 0.6, 0.5), { dirt: 0 });
      if (V === 'b') for (const s of [-1, 1]) slab(-1.6, s * 0.44 - 0.05, -1.0, s * 0.44 + 0.05, 0.75, 0.1, M.dark, { dirt: 0 });
    } else {
      // a mortar shell: a finned teardrop, nose cap in team colour (A), plain olive (B), with a fuze (C)
      const body = M.paint(V === 'b' ? '#4a5038' : '#2c3034', { rivets: false });
      lathe([[-0.9, 0.1], [-0.7, 0.26], [0.2, 0.34], [0.8, 0.22], [1.1, 0.06]], body);
      if (V === 'a') lathe([[0.75, 0.24], [1.12, 0.05]], teamM);
      if (V === 'c') lathe([[0.9, 0.16], [1.3, 0.08], [1.35, 0.02]], M.paint('#b79a3a', { rivets: false }));
      for (const a of [0, 1.571, 3.142, 4.712]) fin(-1.3, -0.8, 0.35, 0.03, M.paint('#5d636a', { rivets: false }), a + 0.785);
    }
    return;
  }

  // ======================================================================== loot crate
  if (ITEM === 'crate') {
    slantCam(70); shadowTight(4); catcher(0.45);
    const tint = M.paint('#e8e8e8', { rivets: false }); tint.userData.tint = 1;
    const g = group(0, 0, 0, 0.35);
    if (V === 'a') {
      // Salvage crate: a rugged steel-framed crate (the workers' crate grown up), its lid panel in the good's colour,
      // corner castings and two handles
      const frameM = M.paint('#6a7077', { rivets: false }), dk = M.plain('#1f2226', 0.7, 0.3);
      box(1.7, 1.15, 1.7, dk, 0, 0, 0, { parent: g, dirtH: 0.6 });
      for (const x of [-0.82, 0.82]) for (const z of [-0.82, 0.82]) box(0.16, 1.2, 0.16, frameM, x, 0, z, { parent: g, dirt: 0.4 });
      for (const y of [0, 1.06]) for (const s of [-1, 1]) { box(1.8, 0.14, 0.14, frameM, 0, y, s * 0.82, { parent: g }); box(0.14, 0.14, 1.8, frameM, s * 0.82, y, 0, { parent: g }); }
      box(1.45, 0.05, 1.45, tint, 0, 1.15, 0, { parent: g, dirt: 0 });
      box(0.08, 0.06, 1.45, M.plain('#202226', 0.6, 0.4), 0, 1.17, 0, { parent: g, dirt: 0 });
      for (const s of [-1, 1]) box(0.5, 0.12, 0.08, M.steel, 0, 0.7, s * 0.9, { parent: g, dirt: 0 });
    } else if (V === 'b') {
      // Field case: a ribbed olive steel box with a hinged lid, a stencilled band of the good's colour round it,
      // latches, a little dented
      const olive = M.ribbed('#4e553e', { period: 24 }), lid = M.paint('#5b6248', { rivets: false });
      box(1.9, 0.95, 1.25, olive, 0, 0, 0, { parent: g, dirtH: 0.5 });
      box(1.96, 0.2, 1.31, tint, 0, 0.55, 0, { parent: g, dirt: 0 });
      box(1.98, 0.2, 1.33, lid, 0, 0.95, 0, { parent: g, dirt: 0.2 });
      for (const x of [-0.6, 0.6]) box(0.18, 0.3, 0.06, M.steel, x, 0.8, 0.67, { parent: g, dirt: 0 });
      box(0.6, 0.04, 0.14, M.plain('#111', 0.6, 0.4), 0, 1.15, 0, { parent: g, dirt: 0 });
    } else {
      // Strapped pallet: a timber pallet carrying a load under a tarp of the good's colour, two ratchet straps
      box(2.0, 0.22, 1.6, M.wood, 0, 0, 0, { parent: g, dirtH: 0.2 });
      const tg = new THREE.BoxGeometry(1.8, 1.0, 1.4, 8, 4, 8), p = tg.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = y > 0 ? 0.9 + 0.08 * Math.sin(p.getX(i) * 6) : 1; p.setXYZ(i, p.getX(i) * k + 0.03 * Math.sin(p.getZ(i) * 9), y + 0.04 * Math.sin(p.getX(i) * 7 + p.getZ(i) * 5), p.getZ(i) * k); }
      tg.translate(0, 0.5, 0); tg.computeVertexNormals();
      mesh(tg, tint, 0, 0.22, 0, { parent: g, dirt: 0.3, dirtH: 0.8 });
      for (const x of [-0.5, 0.5]) { box(0.14, 1.06, 1.46, M.plain('#d09a26', 0.7, 0), x, 0.2, 0, { parent: g, dirt: 0 }); }
    }
    g.traverse((o) => { if (o.isMesh && o.material === tint) o.userData.tint = 1; });
    return;
  }

  // ======================================================================== loose cargo, one cell
  if (ITEM === 'cargo') {
    topCam(); tone(0.66); shadowTight(4); catcher(0.38);
    const col = GC[GOOD] || '#9aa0a8', c3 = new THREE.Color(col);
    const goodM = (k = 1, rough = 0.8, metal = 0.1) => M.plain('#' + c3.clone().multiplyScalar(k).getHexString(), rough, metal);
    // (lit a little from within, but kept out of the glow pass: a load shouldn't bloom)
    const xtalM = new THREE.MeshStandardMaterial({ color: '#c9b0ff', emissive: '#7a4ad0', emissiveIntensity: 0.25, roughness: 0.15, flatShading: true });
    const uranM = new THREE.MeshStandardMaterial({ color: '#7fc23a', emissive: '#7fe03a', emissiveIntensity: 0.25, roughness: 0.7 });
    const fisM = new THREE.MeshStandardMaterial({ color: '#d8f04a', emissive: '#d8f04a', emissiveIntensity: 0.3, roughness: 0.5 });
    const lumps = (n, r, mats, spread = 1.0, h = 0.4, flat = 0.7) => { for (let i = 0; i < n; i++) { const a = R(0, 6.28), rr = Math.sqrt(L.rnd()) * spread, s = r * R(0.6, 1.2), geo = new THREE.DodecahedronGeometry(s, 0); geo.scale(1, flat, 1); mesh(geo, mats[i % mats.length], Math.cos(a) * rr, h * Math.max(0, 1 - rr / (spread + 0.2)) + s * 0.4, Math.sin(a) * rr, { dirt: 0.2, dirtH: s, ry: R(0, 6) }); } };
    const ingot = (x, y, z, ry, mat) => { const geo = new THREE.BoxGeometry(0.9, 0.22, 0.34); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.86); p.setZ(i, p.getZ(i) * 0.75); } geo.computeVertexNormals(); geo.translate(0, 0.11, 0); mesh(geo, mat, x, y, z, { ry, dirt: 0 }); };
    const drum = (x, z, mat, band) => { cyl(0.42, 0.9, mat, x, 0, z, { seg: 24, dirt: 0.2 }); for (const y of [0.3, 0.6]) cyl(0.43, 0.05, M.dark, x, y, z, { seg: 24, dirt: 0 }); cyl(0.38, 0.02, band || mat, x, 0.9, z, { seg: 24, dirt: 0 }); cyl(0.07, 0.04, M.steel, x + 0.2, 0.9, z, { seg: 10, dirt: 0 }); };
    const sack = (x, z, ry, mat) => { const geo = new THREE.SphereGeometry(0.45, 18, 10); geo.scale(1.3, 0.45, 0.85); return mesh(geo, mat, x, 0.2, z, { ry, dirt: 0.3, dirtH: 0.4 }); };
    // the raw load for each good (A, and under B's tarp and in C's bins)
    function raw(scale = 1) {
      const gr = group(0, 0, 0); gr.scale.setScalar(scale);
      const O = (o = {}) => Object.assign({ parent: gr }, o);
      const sub = (fn) => { const before = root.children.length; fn(); const added = root.children.slice(before); for (const m of added) gr.attach(m); };
      sub(() => {
        if (GOOD === 'ore') lumps(26, 0.26, [goodM(0.55, 0.9), goodM(0.42, 0.9), M.plain('#4a3a30', 0.9, 0)], 1.0, 0.45);
        else if (GOOD === 'uranium') lumps(22, 0.26, [M.plain('#3e4a36', 0.9, 0), M.plain('#55603f', 0.9, 0), uranM], 1.0, 0.4);
        else if (GOOD === 'stone') lumps(9, 0.42, [goodM(0.75, 0.95), goodM(0.6, 0.95)], 0.8, 0.3, 0.85);
        else if (GOOD === 'crystal') { for (let i = 0; i < 9; i++) { const a = R(0, 6.28), r = R(0, 0.8); const g2 = new THREE.ConeGeometry(R(0.12, 0.2), R(0.6, 1.0), 6); g2.translate(0, 0.35, 0); const m = mesh(g2, xtalM, Math.cos(a) * r, 0.05, Math.sin(a) * r, { dirt: 0 }); m.rotation.set(R(-1.2, 1.2), 0, R(-1.2, 1.2)); } }
        else if (GOOD === 'alloy') { const am = M.plain('#9fc2d6', 0.35, 0.85); for (const a of [-0.48, 0.48]) for (const b of [-0.4, 0, 0.4]) ingot(a, 0, b, 0, am); for (const a of [-0.4, 0, 0.4]) for (const b of [-0.48, 0.48]) ingot(a, 0.22, b, Math.PI / 2, am); for (const a of [-0.48, 0.48]) for (const b of [-0.2, 0.2]) ingot(a, 0.44, b, 0, am); }
        else if (GOOD === 'chip') { box(1.6, 0.18, 1.2, M.plain('#2b2f2a', 0.6, 0.3), 0, 0, 0, { dirt: 0 }); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { box(0.3, 0.06, 0.3, M.plain('#1a1c1a', 0.4, 0.3), -0.55 + i * 0.37, 0.18, -0.37 + j * 0.37, { dirt: 0 }); box(0.16, 0.02, 0.16, goodM(0.8, 0.4, 0.5), -0.55 + i * 0.37, 0.24, -0.37 + j * 0.37, { dirt: 0, cast: false }); } }
        else if (GOOD === 'fiber') { for (let i = 0; i < 3; i++) { const g2 = new THREE.CylinderGeometry(0.32, 0.32, 1.7, 16); g2.rotateZ(Math.PI / 2); mesh(g2, M.plain('#2e9a77', 0.85, 0), 0, 0.32 + (i === 2 ? 0.5 : 0), i === 2 ? 0 : (i - 0.5) * 0.66, { dirt: 0.3 }); for (const x of [-0.45, 0.45]) { const t = new THREE.TorusGeometry(0.33, 0.03, 6, 20); t.rotateY(Math.PI / 2); mesh(t, M.plain('#8a6a3a', 0.8, 0), x, 0.32 + (i === 2 ? 0.5 : 0), i === 2 ? 0 : (i - 0.5) * 0.66, { dirt: 0 }); } } }
        else if (GOOD === 'cement') { for (const [x, z, ry] of [[-0.35, -0.35, 0.1], [0.38, -0.3, -0.1], [-0.3, 0.38, 0.05], [0.4, 0.35, 0.15]]) sack(x, z, ry, M.plain('#b9c0c8', 0.9, 0)); sack(0, 0, 1.5, M.plain('#a8b0ba', 0.9, 0)).position.y = 0.48; }
        else if (GOOD === 'asphalt') { for (let i = 0; i < 4; i++) box(0.62, 0.36, 0.62, M.plain('#1d1e21', 0.5, 0.1), (i % 2 - 0.5) * 0.68, 0, (Math.floor(i / 2) - 0.5) * 0.68, { dirt: 0.2 }); }
        else if (GOOD === 'crude' || GOOD === 'fuel') { for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) drum(x, z, M.paint(GOOD === 'fuel' ? '#b8325a' : '#5a4636', { rivets: false }), GOOD === 'fuel' ? M.plain('#e8e4d8', 0.6, 0) : null); }
        else if (GOOD === 'ammo') { for (let i = 0; i < 4; i++) { const x = (i % 2 - 0.5) * 0.8, z = (Math.floor(i / 2) - 0.5) * 0.6; box(0.74, 0.4, 0.52, M.paint('#5a5f3e', { rivets: false }), x, 0, z, { dirt: 0.2 }); box(0.74, 0.05, 0.12, M.plain('#d8b23a', 0.6, 0), x, 0.4, z, { dirt: 0 }); } box(0.74, 0.4, 0.52, M.paint('#5a5f3e', { rivets: false }), 0, 0.4, 0, { dirt: 0.2 }); }
        else if (GOOD === 'warhead') { box(1.9, 0.2, 0.8, M.wood, 0, 0, 0); for (const x of [-0.6, 0.6]) box(0.12, 0.35, 0.8, M.wood, x, 0.2, 0); const g2 = new THREE.CylinderGeometry(0.28, 0.28, 1.5, 20); g2.rotateZ(Math.PI / 2); mesh(g2, M.paint('#5c6142', { rivets: false }), -0.1, 0.62, 0, { dirt: 0 }); const n2 = new THREE.ConeGeometry(0.28, 0.5, 20); n2.rotateZ(-Math.PI / 2); mesh(n2, M.plain('#1c1d1b', 0.7, 0.2), 0.9, 0.62, 0, { dirt: 0 }); const b2 = new THREE.CylinderGeometry(0.29, 0.29, 0.14, 20); b2.rotateZ(Math.PI / 2); mesh(b2, M.plain('#d8b23a', 0.6, 0), 0.55, 0.62, 0, { dirt: 0 }); }
        else if (GOOD === 'fissile') { for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) { cyl(0.36, 0.8, M.plain('#8a8f94', 0.4, 0.8), x, 0, z, { seg: 20 }); cyl(0.3, 0.04, M.plain('#d8d23a', 0.5, 0.1), x, 0.8, z, { seg: 20, dirt: 0 }); cyl(0.12, 0.03, fisM, x, 0.82, z, { seg: 12, dirt: 0, cast: false }); } }
        else lumps(14, 0.3, [goodM(0.7)], 0.9, 0.35);
      });
      return gr;
    }
    if (V === 'a') raw(1);
    else if (V === 'b') {
      // under a tarp of the good's colour, lashed with two straps; the load's shape shows through
      const gr = raw(0.95); gr.updateMatrixWorld(true);
      const box3 = new THREE.Box3().setFromObject(gr), hgt = Math.max(0.35, box3.max.y);
      const tg = new THREE.BoxGeometry(2.25, 1, 2.0, 18, 6, 16), p = tg.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i) + 0.5; const edge = Math.max(Math.abs(x) / 1.125, Math.abs(z) / 1.0); const top = hgt * (1 - Math.pow(edge, 6)) * (0.9 + 0.1 * Math.sin(x * 5 + z * 4)) + 0.06; p.setXYZ(i, x * (1 + 0.02 * Math.sin(z * 7)), y * top, z); }
      tg.computeVertexNormals(); gr.visible = false;
      mesh(tg, goodM(0.78, 0.85, 0), 0, 0, 0, { dirt: 0.25, dirtH: hgt });
      for (const x of [-0.5, 0.5]) { const sg = new THREE.BoxGeometry(0.12, 1, 2.06, 1, 6, 16), q = sg.attributes.position; for (let i = 0; i < q.count; i++) { const z = q.getZ(i), edge = Math.abs(z) / 1.03; q.setY(i, (q.getY(i) + 0.5) * (hgt * (1 - Math.pow(edge, 6)) + 0.09)); } sg.computeVertexNormals(); mesh(sg, M.plain('#2a2c30', 0.6, 0.2), x, 0, 0, { dirt: 0 }); }
    } else {
      // a squat open steel tote (an IBC cage for the liquids) holding the load, a band in the good's colour
      const steel = M.paint('#5c636a', { rivets: false, panelW: 128 });
      if (GOOD === 'crude' || GOOD === 'fuel') {
        box(2.1, 1.0, 2.1, M.plain('#e6e2d6', 0.4, 0), 0, 0.05, 0, { dirt: 0.3 });
        for (const s of [-1, 1]) { box(2.2, 1.1, 0.07, M.steel, 0, 0, s * 1.08, { dirt: 0 }); box(0.07, 1.1, 2.2, M.steel, s * 1.08, 0, 0, { dirt: 0 }); }
        for (const x of [-0.5, 0, 0.5]) box(0.05, 0.05, 2.2, M.steel, x, 1.08, 0, { dirt: 0 });
        cyl(0.28, 0.1, goodM(0.9, 0.5), 0, 1.05, 0, { seg: 20, dirt: 0 });
      } else {
        const T = 1.05; box(2.2, 0.1, 2.2, steel, 0, 0, 0, { dirt: 0 });
        for (const s of [-1, 1]) { box(2.2, 0.62, 0.08, steel, 0, 0, s * (T + 0.02), { dirt: 0.3 }); box(0.08, 0.62, 2.2, steel, s * (T + 0.02), 0, 0, { dirt: 0.3 }); box(2.24, 0.14, 0.1, goodM(0.9, 0.5), 0, 0.4, s * (T + 0.03), { dirt: 0 }); }
        for (const x of [-1.07, 1.07]) for (const z of [-1.07, 1.07]) box(0.16, 0.7, 0.16, M.dark, x, 0, z, { dirt: 0 });
        const gr = raw(0.82); gr.position.y = 0.1;
      }
    }
    return;
  }

  // ======================================================================== feed links
  if (ITEM === 'feed') {
    topCam(); tone(0.66); shadowTight(4); catcher(0.38);
    const Y = 0.9;                                                   // the span's top height above the ground
    const legs = (x) => { for (const s of [-1, 1]) { box(0.12, Y - 0.2, 0.12, M.paint('#4b5157', { rivets: false }), x, 0, s * 0.55, { dirt: 0.3 }); } box(0.12, 0.1, 1.2, M.paint('#4b5157', { rivets: false }), x, Y - 0.3, 0, { dirt: 0 }); };
    if (PART === 'pipe') {
      const pm = V === 'a' ? M.paint('#7b5e45', { rivets: false, panelW: 512 }) : V === 'b' ? M.plain('#b9c0c6', 0.32, 0.85) : M.paint('#5a3f2c', { rivets: false });
      hcyl(0.42, 5.2, pm, 0, Y - 0.1, 0, { seg: 28, dirt: 0.2 });
      if (V === 'b') for (let x = -2.2; x <= 2.21; x += 0.55) hcyl(0.44, 0.05, M.plain('#7d848a', 0.4, 0.8), x, Y - 0.1, 0, { seg: 28, dirt: 0 });
      for (const x of [-2.35, 2.35]) hcyl(0.58, 0.16, M.paint('#3e3128', { rivets: false }), x, Y - 0.1, 0, { seg: 24, dirt: 0 });
      if (V === 'c') { hcyl(0.5, 0.35, M.paint('#3e3128', { rivets: false }), 0.6, Y - 0.1, 0, { seg: 24 }); cyl(0.07, 0.5, M.steel, 0.6, Y + 0.3, 0, { seg: 8, dirt: 0 }); const t = new THREE.TorusGeometry(0.32, 0.05, 6, 20); t.rotateX(Math.PI / 2); mesh(t, M.plain('#b8322a', 0.5, 0.3), 0.6, Y + 0.8, 0, { dirt: 0 }); }
      for (const x of [-1.4, 1.4]) { box(0.2, Y - 0.5, 0.7, M.paint('#4b5157', { rivets: false }), x, 0, 0, { dirt: 0.3 }); }
      return;
    }
    // belts: four frames; the moving part moves a quarter of its pitch each
    const ph = F / 4;
    if (V === 'a') {
      // Troughed belt: a black rubber belt on idler rollers between two steel side frames, cleats every 0.5
      for (const s of [-1, 1]) slab(-2.6, s * 0.62 - 0.07, 2.6, s * 0.62 + 0.07, Y - 0.25, 0.3, M.paint('#5d646b', { rivets: false }), { dirt: 0 });
      slab(-2.6, -0.52, 2.6, 0.52, Y - 0.1, 0.08, M.plain('#1d1f22', 0.85, 0), { dirt: 0 });
      for (let x = -2.6 + ph * 0.5; x < 2.6; x += 0.5) slab(x - 0.03, -0.5, x + 0.03, 0.5, Y - 0.02, 0.04, M.plain('#2c2f33', 0.8, 0), { dirt: 0 });
      for (let x = -2.25; x < 2.6; x += 0.75) for (const s of [-1, 1]) hcyl(0.07, 0.2, M.steel, x, Y - 0.05, s * 0.6, { axis: 'z', seg: 10, dirt: 0 });
      for (const x of [-1.6, 1.6]) legs(x);
    } else if (V === 'b') {
      // Roller bed: steel rollers across between yellow side rails; the rollers' highlights turn with the frames
      for (const s of [-1, 1]) slab(-2.6, s * 0.6 - 0.08, 2.6, s * 0.6 + 0.08, Y - 0.25, 0.36, M.paint('#c8a02a', { rivets: false }), { dirt: 0.2 });
      for (let x = -2.45; x < 2.6; x += 0.3) { const r = hcyl(0.12, 1.08, M.plain('#8c949b', 0.3, 0.9), x, Y - 0.05, 0, { axis: 'z', seg: 12, dirt: 0 }); r.rotation.z = ph * Math.PI / 2; hcyl(0.125, 0.06, M.plain('#2a2c2f', 0.5, 0.4), x, Y - 0.05, -0.3 + ph * 0.15, { axis: 'z', seg: 12, dirt: 0 }); }
      slab(-2.6, -0.5, 2.6, 0.5, Y - 0.32, 0.04, M.plain('#25272a', 0.8, 0.3), { dirt: 0 });
      for (const x of [-1.6, 1.6]) legs(x);
    } else {
      // Enclosed gallery: a covered conveyor under a corrugated roof with inspection hatches, a lit strip of chevrons
      // along its roof ridge stepping toward the building fed
      const roof = M.ribbed('#7b838b', { period: 10 });
      slab(-2.6, -0.65, 2.6, 0.65, Y - 0.3, 0.3, M.paint('#59616a', { rivets: false }), { dirt: 0.2 });
      const rg = new THREE.CylinderGeometry(0.7, 0.7, 5.2, 24, 1, false, 0, Math.PI); rg.rotateZ(Math.PI / 2); rg.rotateX(Math.PI / 2); rg.scale(1, 0.55, 1);
      mesh(rg, roof, 0, Y, 0, { dirt: 0 });
      for (const x of [-1.8, 0, 1.8]) slab(x - 0.25, -0.67, x + 0.25, -0.5, Y - 0.25, 0.25, M.plain('#2a2c30', 0.6, 0.4), { dirt: 0 });
      for (let k = 0; k < 7; k++) { const x = -2.4 + ((k + ph) % 7) * 0.72; const ch = new THREE.Shape(); ch.moveTo(-0.12, -0.16); ch.lineTo(0.06, 0); ch.lineTo(-0.12, 0.16); ch.lineTo(-0.04, 0.16); ch.lineTo(0.14, 0); ch.lineTo(-0.04, -0.16); ch.closePath(); const cg = new THREE.ExtrudeGeometry(ch, { depth: 0.03, bevelEnabled: false }); cg.rotateX(-Math.PI / 2); mesh(cg, k % 7 === 3 ? M.emit('#9dffb8', 1.4) : M.emit('#58c878', 0.5), x, Y + 0.4, 0, { cast: false, dirt: 0 }); }
      for (const x of [-1.6, 1.6]) legs(x);
    }
    return;
  }

  // ======================================================================== armoured trains
  if (ITEM === 'armor') {
    topCam(); tone(0.6); shadowTight(6);
    const plate = M.paint('#3b4148', { panelW: 128 }), plateHi = M.paint('#4a5159', { panelW: 128 }), rivet = M.plain('#9aa3ad', 0.4, 0.7);
    const len = PART === 'loco' ? [-3.7, 2.4] : [-3.85, 3.85];
    if (PART === 'loco' || PART === 'wagon') {
      const [x0, x1] = len;
      if (V === 'a') {
        // Riveted skirts: heavy side plates over the wheels and up the car's flanks, rows of rivets, a team stripe
        for (const s of [-1, 1]) {
          slab(x0, s * 2.05 - 0.24, x1, s * 2.05 + 0.24, 0, 1.55, plate, { dirtH: 0.8 });
          slab(x0 + 0.1, s * 2.05 - 0.24 + (s > 0 ? 0.3 : 0), x1 - 0.1, s * 2.05 + (s > 0 ? 0.24 : -0.06), 1.55, 0.04, teamM, { dirt: 0 });
          for (let x = x0 + 0.35; x < x1 - 0.2; x += 0.55) sphere(0.06, rivet, x, 1.56, s * 2.05 + s * 0.1, { dirt: 0 });
          for (let x = x0 + 1.6; x < x1 - 1; x += 2.2) slab(x - 0.04, s * 2.05 - 0.25, x + 0.04, s * 2.05 + 0.25, 0.2, 1.36, M.plain('#22262b', 0.6, 0.3), { dirt: 0 });
        }
        for (const x of [x0, x1]) slab(x - 0.12, -2.25, x + 0.12, 2.25, 0, 0.7, plateHi);
      } else if (V === 'b') {
        // Slat armour: a cage of spaced steel bars on brackets round the car, open to the light, a team flag plate
        const bar = M.plain('#565d64', 0.45, 0.75);
        for (const s of [-1, 1]) {
          for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.95) slab(x - 0.05, s * 2.0, x + 0.05, s * 2.45, 0.6, 0.08, bar, { dirt: 0 });
          for (const y of [0.55, 1.0, 1.45]) { const m = hcyl(0.05, x1 - x0, bar, (x0 + x1) / 2, y, s * 2.42, { seg: 8, dirt: 0 }); }
          for (let x = x0 + 0.1; x < x1; x += 0.3) slab(x - 0.025, s * 2.42 - 0.025, x + 0.025, s * 2.42 + 0.025, 0.4, 1.15, bar, { dirt: 0 });
        }
        for (const x of [x0 - 0.05, x1 + 0.05]) for (const y of [0.55, 1.0]) hcyl(0.05, 4.8, bar, x, y, 0, { axis: 'z', seg: 8, dirt: 0 });
        slab(-0.4, -2.5, 0.4, -2.44, 0.6, 0.8, teamM, { dirt: 0 }); slab(-0.4, 2.44, 0.4, 2.5, 0.6, 0.8, teamM, { dirt: 0 });
      } else {
        // Sloped casemate: angled plates leaning in over each side like a roof's eaves, vision slits, a team chevron
        for (const s of [-1, 1]) {
          const g = new THREE.BoxGeometry(x1 - x0, 0.2, 1.3); const m = mesh(g, plate, (x0 + x1) / 2, 1.2, s * 1.7, { dirtH: 0.6 }); m.rotation.x = s * 0.55;
          slab(x0, s * 2.15 - 0.18, x1, s * 2.15 + 0.18, 0, 0.95, plateHi, { dirtH: 0.6 });
          for (let x = x0 + 0.8; x < x1 - 0.5; x += 1.6) { const sl = new THREE.BoxGeometry(0.5, 0.06, 0.1); const q = mesh(sl, M.plain('#0d0e10', 0.6, 0.2), x, 1.5, s * 1.25, { dirt: 0 }); q.rotation.x = s * 0.55; }
        }
        for (const x of [x0, x1]) { const g = new THREE.BoxGeometry(0.2, 1.0, 4.4); const m = mesh(g, plate, x, 0.6, 0, { dirt: 0.3 }); m.rotation.z = (x < 0 ? -1 : 1) * 0.5; }
        const ch = new THREE.Shape(); ch.moveTo(-0.35, -0.5); ch.lineTo(0.15, 0); ch.lineTo(-0.35, 0.5); ch.lineTo(-0.05, 0.5); ch.lineTo(0.45, 0); ch.lineTo(-0.05, -0.5); ch.closePath();
        const cg = new THREE.ExtrudeGeometry(ch, { depth: 0.03, bevelEnabled: false }); cg.rotateX(Math.PI / 2);
        for (const s of [-1, 1]) { const m = mesh(cg, teamM, x1 - 0.9, 1.45, s * 1.6, { dirt: 0, cast: false }); m.rotation.x = s * 0.55; }
      }
      return;
    }
    // the guns: drawn about their pivot (the frame's middle), barrel along +x; the ring is a separate base
    if (PART === 'gun-base') {
      cyl(1.75, 0.3, M.paint('#262b32', { rivets: false }), 0, 0, 0, { seg: 40, dirt: 0.3 });
      L.hoop(1.6, 0.1, teamM, 0, 0.3, 0);
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; sphere(0.06, rivet, Math.cos(a) * 1.35, 0.3, Math.sin(a) * 1.35, { dirt: 0 }); }
      return;
    }
    const housing = V === 'b' ? M.paint('#4e553e', { rivets: false }) : V === 'c' ? M.paint('#5a6069', { panelW: 128 }) : M.paint('#56606b', { rivets: false });
    if (PART === 'gun-pulse') {
      if (V === 'a') { cyl(1.1, 0.6, housing, 0, 0.3, 0, { seg: 28 }); box(3.0, 0.42, 0.62, M.plain('#15191e', 0.5, 0.6), 1.5, 0.5, 0, { dirt: 0 }); cyl(0.36, 0.22, teamGlow, 2.9, 0.5, 0, { seg: 18, cast: false, dirt: 0 }); }
      else if (V === 'b') { box(2.0, 0.7, 1.6, housing, -0.2, 0.3, 0, { dirtH: 0.4 }); for (const s of [-1, 1]) box(1.2, 0.5, 0.2, housing, 0.6, 0.35, s * 0.9, { dirt: 0 }); hcyl(0.22, 2.8, M.plain('#15191e', 0.5, 0.6), 1.8, 0.75, 0, { seg: 16, dirt: 0 }); for (let x = 0.9; x < 2.8; x += 0.35) hcyl(0.27, 0.08, M.plain('#2b3036', 0.5, 0.6), x, 0.75, 0, { seg: 16, dirt: 0 }); cyl(0.26, 0.2, teamGlow, 3.2, 0.65, 0, { seg: 16, cast: false, dirt: 0 }); }
      else { const g = new THREE.CylinderGeometry(0.75, 1.3, 0.8, 6); g.translate(0, 0.4, 0); mesh(g, housing, 0, 0.3, 0, { ry: Math.PI / 6 }); for (const s of [-1, 1]) box(2.6, 0.18, 0.18, M.plain('#15191e', 0.5, 0.6), 1.6, 0.9, s * 0.3, { dirt: 0 }); box(0.5, 0.36, 0.86, M.plain('#2b3036', 0.5, 0.6), 2.7, 0.8, 0, { dirt: 0 }); box(0.12, 0.2, 0.5, teamGlow, 3.0, 0.88, 0, { cast: false, dirt: 0 }); }
    } else {
      const bl = M.plain('#15191e', 0.5, 0.6);
      if (V === 'a') { box(1.8, 0.7, 1.7, housing, 0, 0.3, 0, { dirtH: 0.4 }); for (const s of [-1, 1]) hcyl(0.17, 2.8, bl, 1.9, 0.7, s * 0.42, { seg: 12, dirt: 0 }); box(0.4, 0.1, 0.8, M.hazard, -0.5, 1.0, 0, { dirt: 0 }); }
      else if (V === 'b') { cyl(1.05, 0.7, housing, 0, 0.3, 0, { seg: 24 }); for (const s of [-1, 1]) { hcyl(0.15, 2.6, bl, 1.8, 0.8, s * 0.45, { seg: 12, dirt: 0 }); hcyl(0.22, 0.5, bl, 3.0, 0.8, s * 0.45, { seg: 12, dirt: 0 }); } }
      else { box(1.6, 0.6, 2.0, housing, -0.2, 0.3, 0, { dirtH: 0.4 }); for (const s of [-1, 1]) { box(0.8, 0.9, 0.3, housing, 0.2, 0.3, s * 1.1, { dirt: 0.3 }); hcyl(0.14, 3.0, bl, 1.8, 0.75, s * 0.5, { seg: 12, dirt: 0 }); } hcyl(0.12, 0.6, M.plain('#7a8088', 0.4, 0.7), -0.9, 1.0, 0, { seg: 10, dirt: 0 }); }
    }
    return;
  }
}

// the team pass for crates: white where the good's colour goes (after the glow pass, materials already swapped)
export function after() {
  if (ITEM !== 'crate' || !LL) return;
  // (finish() has replaced every material by black or its glow colour; the tint meshes white, the rest black, snap)
  const { THREE } = LL, white = new THREE.MeshBasicMaterial({ color: 0xffffff }), black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  LL.getRoot().traverse((o) => { if (o.isMesh && o.visible) o.material = o.userData.tint ? white : black; });
  LL.snap('team');
}

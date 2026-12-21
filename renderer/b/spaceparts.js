// Space maps: the parts still drawn in code, as art concepts (three looks each, v=a|b|c), in the space kit's language
// (b/spacekit.js: Cargo Plane gunmetal, Accord white, thin seams, team glow strips).
//   c=gun    the Flagship's main-battery turret, straight down (view top), barrels toward +x (east), W=24 units: the game
//            turns it to its aim over the Flagship art (js/fleet.js drawCapBattery). Team light from team=.
//   c=obox   Orbital platforms' bridge control box, the buildings' 57 degree view on one tile, no pad (a shadow catcher):
//            up=1 its lever / flag up (the bridge up). Its screen and lamps in team= (a pale white while no one holds it).
//   c=seg    a drawbridge's deck, straight down: 3 tiles across (z) by 3 tiles along (x), tileable along x (W=30).
//   c=hinge  the hinge housing across a drawbridge's low end, straight down (W=30), the strip running east of it.
//   c=post   a corner pylon (its lamp lens left white: the game tints its light), the 57 degree view, W small.
//   c=deck   Orbital platforms' deck plating, 4 by 4 tiles (40 units) straight down, tileable (as grave.js c=plate).
//   c=hull   the hull face under a deck's southern edge, seen face on (the terrain's south faces): 1 tile wide, 2 tall
//            (the first tile under the edge over the second), tileable across; k=orb (a station) or k=grave (a wreck).
//   c=wreck  a wreckage pile on a Graveyard hulk (a crag tile), straight down, W=14 (the tile is the middle 10); s= seed.
import { space, num, P } from './spacekit.js';
export const config = { pad: false, size: 1024 };

export default function (L) {
  const { THREE, M } = L;
  const c = P.get('c') || 'gun', v = P.get('v') || 'a', s0 = num('s', 1), up = num('up', 0), kind = P.get('k') || 'orb';
  const Wd = { gun: 24, seg: 30, hinge: 30, deck: 40, wreck: 14, hull: 10, post: 4 }[c];
  const view = c === 'obox' || c === 'post' ? 'building' : c === 'hull' ? 'face' : 'top';
  const K = space(L, { view: view === 'face' ? 'none' : view, W: num('W', Wd), seed: 50 + s0 * 7 });
  const { G, mat, B, C, S, beam, hc, plate, tube, band, strip, lights } = K;
  let sd = 13 + s0 * 977 + v.charCodeAt(0) * 31; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const steel = M.paint('#59636f', { rivets: false }), steelD = M.paint('#46505b', { rivets: false }), steelL = M.paint('#6f7a87', { rivets: false });
  const blue = M.paint('#4a5668', { rivets: false }), blueD = M.paint('#3c4757', { rivets: false });
  const yel = M.plain('#e8b93c', 0.6, 0.2), lens = M.emit('#ffffff', 2.6), team = mat.team;
  const catcher = (op = 0.42) => { const g = new THREE.PlaneGeometry(80, 80); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: op })); m.receiveShadow = true; m.userData.decal = true; L.getRoot().add(m); };

  if (view === 'face') { // face on, looking north (-z), an orthographic frame 10 wide by 20 tall, y from 0 (the deck's edge) down to -20
    const cam = new THREE.OrthographicCamera(-20, 20, 0, -40, 0.1, 200); // (40 across: four tile columns, tileable; the top half is the face)
    cam.position.set(0, 0, 60); cam.lookAt(0, 0, 0); cam.position.set(0, 0, 60); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    // (a 20 x 20 frame: the middle 10 across is the tile column, cut out afterwards)
    L.useCamera(cam);
    L.getScene().traverse((q) => { if (q.isDirectionalLight && q.castShadow) { const sc = q.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.far = 200; q.position.multiplyScalar(3); sc.updateProjectionMatrix(); } });
  }

  // ------------------------------------------------------------------ the Flagship's battery turret
  if (c === 'gun') {
    const Y = 0;
    if (v === 'a') { // Twin Barbette: a round armoured drum on a barbette ring, two long barrels with muzzle brakes
      C(4.4, 0.8, mat.under, 0, Y, 0, { seg: 32 });
      C(3.9, 1.6, mat.armor, 0, Y + 0.8, 0, { seg: 32, rTop: 3.5 });
      C(3.55, 0.12, team, 0, Y + 2.42, 0, { seg: 32, cast: false });
      C(3.3, 0.5, mat.top, 0, Y + 2.4, 0, { seg: 32, rTop: 2.9 });
      B(2.6, 0.5, 3.6, mat.roof, -0.6, Y + 3.0, 0); B(1.2, 0.3, 1.2, mat.dark, -2.0, Y + 3.3, 1.2); B(0.9, 0.35, 0.9, mat.dark, -1.8, Y + 3.3, -1.3);
      for (const z of [-0.95, 0.95]) {
        B(2.0, 1.2, 1.1, mat.armor, 2.9, Y + 2.0, z);
        hc(0.58, 7.4, mat.rail, 6.9, Y + 2.0, z, 'x', { seg: 14, r2: 0.46 });
        hc(0.72, 1.1, mat.steel, 10.4, Y + 2.0, z, 'x', { seg: 14 });
        for (const x of [10.0, 10.8]) B(0.16, 0.5, 1.25, mat.black, x, Y + 2.0, z, { cast: false });
      }
      lights([[-2.9, Y + 3.0, 0, team, 0.2], [0.6, Y + 3.3, 1.5, mat.amber, 0.12]]);
    }
    if (v === 'b') { // Gunhouse: a faceted naval gunhouse with a sloped glacis, three barrels in a mantlet, a rangefinder
      const sh = [[4.6, -2.7], [4.6, 2.7], [-2.0, 3.6], [-4.0, 2.6], [-4.0, -2.6], [-2.0, -3.6]];
      C(4.2, 0.8, mat.under, 0, Y, 0, { seg: 8 });
      plate(sh, Y + 2.6, 1.8, mat.armor, { bevel: 0.25 });
      plate([[3.6, -2.2], [3.6, 2.2], [-1.6, 3.0], [-3.2, 2.1], [-3.2, -2.1], [-1.6, -3.0]], Y + 3.1, 0.5, mat.top, { bevel: 0.15 });
      strip(-3.2, -2.1, -3.2, 2.1, 0.22, Y + 3.15, 0.08, team); strip(3.6, -2.25, -1.6, -3.05, 0.18, Y + 3.15, 0.08, team); strip(3.6, 2.25, -1.6, 3.05, 0.18, Y + 3.15, 0.08, team);
      B(1.4, 1.6, 5.6, mat.rail, 4.8, Y + 1.7, 0);
      for (const z of [-1.5, 0, 1.5]) { hc(0.36, 6.6, mat.rail, 8.4, Y + 1.8, z, 'x', { seg: 12 }); hc(0.46, 0.7, mat.steel, 11.6, Y + 1.8, z, 'x', { seg: 12 }); }
      hc(0.3, 7.0, mat.steel, -0.6, Y + 3.5, 0, 'z', { seg: 10 }); for (const z of [-3.5, 3.5]) C(0.5, 0.4, mat.dark, -0.6, Y + 3.3, z, { seg: 10 });
      B(1.0, 0.3, 0.9, mat.dark, -2.4, Y + 3.4, -1.0); lights([[-2.4, Y + 3.6, 1.1, mat.amber, 0.14]]);
    }
    if (v === 'c') { // Coil Twin: a flat mount carrying two coilgun rails, the coils lit in the team colour, capacitor banks aft
      C(4.0, 0.7, mat.under, 0, Y, 0, { seg: 24 });
      C(3.5, 1.0, mat.armor, 0, Y + 0.7, 0, { seg: 24, rTop: 3.2 });
      B(5.6, 0.9, 5.0, mat.top, -0.4, Y + 1.9, 0);
      for (const z of [-1.5, 1.5]) for (let k = 0; k < 4; k++) B(0.6, 0.7, 1.1, mat.dark, -2.4 + k * 0.75, Y + 2.65, z, {});
      for (const z of [-1.5, 1.5]) for (let k = 0; k < 4; k++) S(0.1, team, -2.4 + k * 0.75, Y + 3.05, z);
      for (const z of [-0.9, 0.9]) {
        B(9.6, 0.55, 0.32, mat.rail, 6.6, Y + 2.2, z - 0.32); B(9.6, 0.55, 0.32, mat.rail, 6.6, Y + 2.2, z + 0.32);
        for (let k = 0; k < 6; k++) { const g = new THREE.TorusGeometry(0.62, 0.16, 8, 16); g.rotateY(Math.PI / 2); L.mesh(g, k % 2 ? team : mat.steel, 3.4 + k * 1.45, Y + 2.2, z, { parent: G, dirt: 0 }); }
        B(0.5, 0.8, 1.6, mat.steel, 11.4, Y + 2.2, z);
      }
      B(1.4, 0.6, 3.6, mat.armor, 2.4, Y + 2.3, 0);
    }
  }

  // ------------------------------------------------------------------ the bridge control box (one tile, 57 degrees)
  if (c === 'obox') {
    catcher();
    const scr = team, haz = M.hazard;
    if (v === 'a') { // Lever Console: a squat armoured console on a plinth, a lit screen, a big throw lever (up: bridge up)
      B(6.2, 0.6, 4.6, mat.under, 0, 0, 0.3); B(6.4, 0.12, 4.8, haz, 0, 0.6, 0.3, { cast: false });
      B(5.0, 2.6, 2.8, steel, 0, 0.72, -0.4);
      const g = new THREE.Group(); g.position.set(0, 3.3, 0.3); g.rotation.x = -0.55; G.add(g);
      L.box(5.0, 0.4, 2.6, steelD, 0, 0, 0, { parent: g, dirt: 0 }); L.box(3.6, 0.08, 1.6, scr, -0.3, 0.4, 0, { parent: g, dirt: 0, cast: false });
      for (let k = 0; k < 3; k++) L.box(0.35, 0.1, 0.35, k === 0 ? mat.amber : mat.dark, 2.0, 0.4, -0.6 + k * 0.6, { parent: g, dirt: 0, cast: false });
      // the lever: a pivot on the console's side, the handle up or down
      C(0.5, 0.6, mat.armor, 2.9, 2.4, 0.4, { seg: 12 });
      const a = up ? 1.25 : 0.35, len = 3.2;
      beam([3.1, 2.7, 0.4], [3.1 + Math.cos(a) * 0.3, 2.7 + Math.sin(a) * len, 0.4 + Math.cos(a) * len * 0.7], 0.32, 0.32, mat.steel);
      S(0.55, up ? M.plain('#c8312a', 0.5) : M.plain('#2fa35a', 0.5), 3.1 + Math.cos(a) * 0.3, 2.7 + Math.sin(a) * len, 0.4 + Math.cos(a) * len * 0.7, { cast: true });
      L.mark('lamp', -2.6, 3.6, -1.3); S(0.32, lens, -2.6, 3.4, -1.3); C(0.4, 0.3, mat.dark, -2.6, 3.0, -1.3, { seg: 10 });
    }
    if (v === 'b') { // Signal Bollard: a tall hazard-banded pylon, a lamp ring in the holder's colour, a semaphore arm (up: raised)
      C(2.6, 0.5, mat.under, 0, 0, 0, { seg: 8 });
      C(1.6, 5.4, steel, 0, 0.5, 0, { seg: 8, rTop: 1.3 });
      for (const y of [1.2, 2.4]) C(1.62, 0.5, haz, 0, 0.5 + y, 0, { seg: 8, cast: false });
      C(1.45, 0.4, scr, 0, 5.0, 0, { seg: 16, cast: false });
      C(1.2, 0.8, mat.armor, 0, 5.4, 0, { seg: 8, rTop: 0.8 }); S(0.4, lens, 0, 6.5, 0); L.mark('lamp', 0, 6.5, 0);
      B(1.6, 1.6, 0.5, steelD, 0, 2.8, 1.45); B(1.0, 0.8, 0.08, scr, 0, 3.0, 1.72, { cast: false });
      const a = up ? 1.2 : -0.2;
      beam([1.2, 4.4, 0], [1.2 + Math.cos(a) * 3.6, 4.4 + Math.sin(a) * 3.6, 0], 0.45, 0.25, yel);
      for (let k = 1; k < 4; k++) B(0.5, 0.5, 0.3, mat.black, 1.2 + Math.cos(a) * k * 0.9, 4.4 + Math.sin(a) * k * 0.9, 0.05, { ry: 0, cast: false });
    }
    if (v === 'c') { // Kiosk: a small control booth, a sloped roof, a lit window in the holder's colour, a hazard step
      B(6.4, 0.4, 5.6, mat.under, 0, 0, 0); B(6.0, 0.1, 1.2, haz, 0, 0.4, 2.3, { cast: false });
      B(5.0, 4.2, 4.0, blue, 0, 0.4, -0.4);
      plate([[-2.8, -2.8], [2.8, -2.8], [2.8, 2.0], [-2.8, 2.0]], 4.9, 0.4, mat.roof, { bevel: 0.1 }).rotation.x = -0.18;
      B(3.6, 1.6, 0.1, scr, 0, 2.4, 1.62, { cast: false }); B(3.8, 0.2, 0.3, mat.armor, 0, 2.3, 1.7); B(0.2, 1.8, 0.2, mat.armor, 0, 2.4, 1.7);
      B(1.2, 2.6, 0.1, steelD, -1.9, 0.5, 1.62); // a door
      C(0.18, 1.6, mat.steel, 2.3, 5.0, -1.5, { seg: 6 }); S(0.35, lens, 2.3, 6.7, -1.5); L.mark('lamp', 2.3, 6.7, -1.5);
      // a flag on the roof: up (raised bridge) or dipped
      const fy = up ? 6.2 : 5.3; B(0.12, 2.6, 0.12, mat.steel, -2.2, 4.8, -1.6); B(1.4, 0.9, 0.06, up ? M.plain('#c8312a', 0.6) : M.plain('#2fa35a', 0.6), -1.45, fy, -1.6);
    }
  }

  // ------------------------------------------------------------------ the drawbridge: deck segment, hinge, corner post
  if (c === 'seg') { // 3 tiles along x by 3 across z; seams every tile along, so any 10-unit slice tiles
    for (let k = 0; k < 3; k++) {
      const x0 = -15 + k * 10;
      if (v === 'a') { // Hazard Span: steel plates, chevron grip strips, yellow-black edge bands, a lane of tread lights
        plate([[x0 + 0.1, -12.6], [x0 + 9.9, -12.6], [x0 + 9.9, 12.6], [x0 + 0.1, 12.6]], 0.3, 0.3, steel, { bevel: 0.05 });
        for (const z of [-13.9, 13.9]) B(9.8, 0.36, 2.4, M.hazard, x0 + 5, 0.32, z);
        for (const z of [-7, 0, 7]) for (let q = 0; q < 2; q++) { const xx = x0 + 2.5 + q * 5; strip(xx - 1, z - 1.4, xx + 0.4, z, 0.5, 0.34, 0.06, yel); strip(xx + 0.4, z, xx - 1, z + 1.4, 0.5, 0.34, 0.06, yel); }
        for (const z of [-10, 10]) B(9.6, 0.1, 0.3, mat.seam, x0 + 5, 0.32, z, { cast: false });
        for (const z of [-3.5, 3.5]) S(0.22, mat.amber, x0 + 5, 0.38, z);
      }
      if (v === 'b') { // Truss Leaf: open grating over a dark gap, steel trusses along both edges, a kerb rail
        B(9.9, 0.2, 24.4, M.grating, x0 + 5, 0.1, 0, { cast: false });
        for (const z of [-5, 5]) B(9.9, 0.3, 0.6, mat.rail, x0 + 5, 0.25, z);
        for (const s of [-1, 1]) {
          const z = s * 13.6; B(9.9, 1.4, 1.2, mat.armor, x0 + 5, 0.7, z); B(9.9, 0.2, 1.4, mat.top, x0 + 5, 1.5, z);
          beam([x0 + 0.5, 1.2, z], [x0 + 5, 2.6, z], 0.35, 0.35, mat.steel); beam([x0 + 5, 2.6, z], [x0 + 9.5, 1.2, z], 0.35, 0.35, mat.steel);
          B(9.9, 0.25, 0.25, mat.steel, x0 + 5, 2.6, z);
        }
      }
      if (v === 'c') { // Armoured Ramp: heavy ribbed plates across, tank-tread grips, an Accord-white kerb with blue lamps
        plate([[x0 + 0.1, -12.6], [x0 + 9.9, -12.6], [x0 + 9.9, 12.6], [x0 + 0.1, 12.6]], 0.3, 0.3, blue, { bevel: 0.05 });
        for (let q = 0; q < 5; q++) B(0.5, 0.3, 23, blueD, x0 + 1 + q * 2, 0.42, 0);
        for (const s of [-1, 1]) { B(9.9, 0.8, 1.8, mat.accord, x0 + 5, 0.4, s * 13.7); S(0.25, M.emit('#8fd0ff', 2.4), x0 + 5, 1.3, s * 13.7); }
        B(9.8, 0.06, 0.6, yel, x0 + 5, 0.46, 0, { cast: false });
      }
    }
  }
  if (c === 'hinge') { // across z at x = -10 (the strip runs east of it): a housing, its hydraulics
    if (v === 'a') { hc(1.4, 30, mat.armor, -11, 1.0, 0, 'z', { seg: 16 }); for (const z of [-14, 14]) C(2.0, 2.2, mat.under, -11, 0, z, { seg: 8 }); for (const z of [-9, 0, 9]) B(2.2, 1.2, 2.2, M.hazard, -11, 1.4, z); }
    if (v === 'b') { B(3.2, 1.6, 30, mat.rail, -11, 0, 0); for (let k = -3; k <= 3; k++) { C(0.9, 1.0, mat.steel, -11, 1.6, k * 4, { seg: 10 }); } for (const z of [-14, 14]) B(4, 3.6, 2.4, mat.armor, -11, 0, z); }
    if (v === 'c') { hc(1.8, 30, mat.accord, -11, 1.2, 0, 'z', { seg: 20 }); for (const z of [-10, 10]) { beam([-11, 1.4, z], [-6, 0.6, z], 0.8, 0.8, mat.steel); C(1.1, 1.0, mat.armor, -6, 0, z, { seg: 10 }); } for (const z of [-14.5, 14.5]) B(3.6, 3.0, 2.0, mat.armor, -11, 0, z); }
  }
  if (c === 'post') { // a corner pylon, its lamp lens white (the game tints its light red, amber or green)
    catcher();
    if (v === 'a') { B(1.6, 2.6, 1.6, mat.armor, 0, 0, 0); B(1.66, 0.5, 1.66, M.hazard, 0, 1.0, 0, { cast: false }); S(0.55, lens, 0, 3.0, 0); }
    if (v === 'b') { C(0.9, 3.4, steelD, 0, 0, 0, { seg: 8 }); C(1.1, 0.3, mat.armor, 0, 3.4, 0, { seg: 8 }); S(0.6, lens, 0, 4.0, 0); }
    if (v === 'c') { B(1.8, 1.8, 1.8, mat.accord, 0, 0, 0); C(0.7, 0.7, lens, 0, 1.8, 0, { seg: 12 }); }
    L.mark('lamp', 0, 3, 0);
  }

  // ------------------------------------------------------------------ the deck plating (4 x 4 tiles, tileable)
  if (c === 'deck') {
    const pp = (h) => M.paint(h, { rivets: false }), base = v === 'a' ? [pp('#4a5668'), pp('#465265'), pp('#4f5b6d')] : v === 'b' ? [pp('#565f6a'), pp('#525b66'), pp('#5b646f')] : [pp('#59626c'), pp('#555e68'), pp('#5d6670')];
    for (let pz = 0; pz < 2; pz++) for (let px = 0; px < 2; px++) {
      const x0 = -20 + px * 20, z0 = -20 + pz * 20;
      if (v === 'a') { // Station Panels: 2 x 2 tile panels of four plates, rivet rows, hatches, cable trays, a few deck lights
        for (let qz = 0; qz < 2; qz++) for (let qx = 0; qx < 2; qx++) {
          const a = x0 + qx * 10 + 0.12, b = z0 + qz * 10 + 0.12, k = Math.floor(r() * 3);
          plate([[a, b], [a + 9.76, b], [a + 9.76, b + 9.76], [a, b + 9.76]], 0.05, 0.25, base[k], { bevel: 0.05 });
          for (let s = 0.8; s < 9.6; s += 1.6) for (const [x, z] of [[a + s, b + 0.45], [a + s, b + 9.3]]) C(0.09, 0.08, mat.steel, x, 0.32, z, { seg: 6, cast: false });
          const roll = r();
          if (roll < 0.08) { B(4.2, 0.08, 3.0, mat.dark, a + 4.9, 0.32, b + 4.9, { cast: false }); B(3.8, 0.12, 0.25, mat.steel, a + 4.9, 0.36, b + 3.6); B(3.8, 0.12, 0.25, mat.steel, a + 4.9, 0.36, b + 6.2); }
          else if (roll < 0.16) { for (let s = 0; s < 6; s++) B(3.2, 0.06, 0.18, mat.black, a + 4.9, 0.32, b + 3.4 + s * 0.6, { cast: false }); }
          else if (roll < 0.24) { B(9.6, 0.35, 0.8, mat.rail, a + 4.88, 0.45, b + 8.0); for (let s = 0; s < 4; s++) B(0.2, 0.4, 0.9, mat.steel, a + 1.5 + s * 2.4, 0.5, b + 8.0); }
          else if (roll < 0.28) { B(9.6, 0.04, 0.7, M.hazard, a + 4.88, 0.31, b + 1.6, { cast: false }); }
        }
        for (const [x, z] of [[x0 + 0.6, z0 + 0.6], [x0 + 19.4, z0 + 19.4]]) S(0.26, M.emit('#9fd8ff', 1.4), x, 0.4, z);
      }
      if (v === 'b') { // Grip Deck: anti-slip plates (raised diamond studs), pale edging, recessed lights at the panel corners
        for (let qz = 0; qz < 2; qz++) for (let qx = 0; qx < 2; qx++) {
          const a = x0 + qx * 10 + 0.15, b = z0 + qz * 10 + 0.15, k = Math.floor(r() * 3);
          plate([[a, b], [a + 9.7, b], [a + 9.7, b + 9.7], [a, b + 9.7]], 0.05, 0.25, base[k], { bevel: 0.08 });
          for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2 === 0) B(0.55, 0.06, 0.18, mat.steel, a + 0.9 + i * 0.99, 0.31, b + 0.9 + j * 0.99, { ry: (i + j) % 4 ? 0.785 : -0.785, cast: false });
          if (r() < 0.25) B(9.4, 0.05, 0.5, mat.accordD, a + 4.85, 0.33, b + 0.6, { cast: false });
        }
        for (const [x, z] of [[x0 + 0.2, z0 + 0.2], [x0 + 10.2, z0 + 10.2]]) { C(0.6, 0.06, mat.dark, x, 0.3, z, { seg: 12, cast: false }); S(0.3, M.emit('#ffd690', 1.2), x, 0.33, z); }
      }
      if (v === 'c') { // Hangar Floor: long ribbed planks running east-west, painted guide lines, tie-down rings
        for (let q = 0; q < 8; q++) { const z = z0 + 0.1 + q * 2.5, k = Math.floor(r() * 3); plate([[x0 + 0.1, z], [x0 + 19.9, z], [x0 + 19.9, z + 2.4], [x0 + 0.1, z + 2.4]], 0.05, 0.25, base[k], { bevel: 0.06 }); B(19.8, 0.04, 0.12, mat.black, x0 + 10, 0.3, z + 1.2, { cast: false }); }
        if (r() < 0.6) B(19.8, 0.04, 0.45, M.plain('#d8c25a', 0.7), x0 + 10, 0.32, z0 + 10, { cast: false });
        for (const [x, z] of [[x0 + 5, z0 + 5], [x0 + 15, z0 + 15]]) { const g = new THREE.TorusGeometry(0.5, 0.12, 6, 14); g.rotateX(Math.PI / 2); L.mesh(g, mat.steel, x, 0.32, z, { parent: G, dirt: 0 }); }
        if (r() < 0.4) { const a = x0 + 4 + r() * 10, b = z0 + 4 + r() * 10; B(3.4, 0.1, 3.4, mat.dark, a, 0.3, b, { cast: false }); B(3.0, 0.12, 0.2, mat.amber, a, 0.36, b - 1.4, { cast: false }); }
      }
    }
    for (const k of [-20, 0, 20]) { B(40, 0.06, 0.24, mat.seam, 0, 0.32, k, { cast: false }); B(0.24, 0.06, 40, mat.seam, k, 0.32, 0, { cast: false }); }
  }

  // ------------------------------------------------------------------ the hull face under a southern edge (face on)
  if (c === 'hull') {
    // A wall in the x-y plane (facing +z, toward the camera), x -5..5 (drawn wider so it tiles), y 0 (the edge) to -20.
    const wreck = kind === 'grave';
    const hullM = wreck ? M.paint('#40454c', { rivets: false }) : v === 'c' ? M.paint('#cfccc2', { rivets: false }) : M.paint('#4b5566', { rivets: false });
    const hullD = wreck ? M.paint('#30343a', { rivets: false }) : v === 'c' ? M.paint('#a9a69d', { rivets: false }) : M.paint('#3a4352', { rivets: false });
    const port = wreck ? M.plain('#0a0b0d', 0.9) : M.emit(v === 'b' ? '#ffd690' : '#9fd8ff', 1.6);
    const deadPort = M.plain('#0a0b0d', 0.9);
    for (let idx = -3; idx <= 2; idx++) { // four tile columns (x -20..20), each its own, the pattern repeating every 40 so it tiles
      const ox = idx * 10 + 5, kq = ((idx % 4) + 4) % 4, off = kq * 10; sd = 101 + kq * 7919 + v.charCodeAt(0) * 13 + (wreck ? 5 : 0);
      if (v === 'a') { // Ribbed Hull: horizontal hull strakes with a row of ports, vertical ribs every half tile, a lip under the deck
        B(10.0, 1.4, 1.2, mat.armor, ox, -1.4, 0.6); B(10, 0.25, 1.3, mat.steel, ox, -1.65, 0.6);
        for (let q = 0; q < 4; q++) B(9.96, 4.2, 0.6, q % 2 ? hullD : hullM, ox, -1.6 - (q + 1) * 4.4, 0);
        for (const x of [-2.5, 2.5]) B(0.6, 17.6, 0.9, mat.rail, ox + x, -19.2, 0.2);
        for (const x of [-4.2, -0.8, 0.8, 4.2]) { const p0 = r() < (wreck ? 0.6 : 0.15) ? deadPort : port; B(0.9, 0.6, 0.2, p0, ox + x, -4.2, 0.35, { cast: false }); }
      }
      if (v === 'b') { // Pod Belt: a belt of round modules under the deck, conduit runs, a lit hatch now and then
        B(10.0, 1.0, 1.6, mat.armor, ox, -1.0, 0.8);
        B(10, 20, 0.4, hullD, ox, -20, -0.6);
        for (const x of [-2.5, 2.5]) { hc(2.0, 5.2, hullM, ox + x, -3.6, 0.6, 'z', { seg: 16 }); C(1.4, 0.2, mat.dark, ox + x, -3.6, 3.2, { seg: 16 }); }
        for (const x of [-2.5, 2.5]) { const g = new THREE.CircleGeometry(0.7, 16); L.mesh(g, r() < (wreck ? 0.6 : 0.2) ? deadPort : port, ox + x, -3.6, 3.35, { parent: G, dirt: 0, cast: false }); }
        for (const y of [-7.4, -8.2]) B(10, 0.4, 0.5, mat.rail, ox, y, 0.1);
        for (let q = 0; q < 3; q++) B(9.96, 3.0, 0.4, q % 2 ? hullM : hullD, ox, -10.5 - q * 3.2, -0.2);
      }
      if (v === 'c') { // Accord Keel: pale Accord-white plates tapering into a dark keel truss, navigation strip lights
        B(10.0, 1.2, 1.4, mat.accord, ox, -1.2, 0.7);
        for (let q = 0; q < 3; q++) B(9.96, 3.0, 0.5, q % 2 ? hullD : hullM, ox, -4.3 - q * 3.1, 0.2 - q * 0.3);
        B(10, 0.3, 0.3, M.emit(wreck ? '#2a2c2e' : '#8fd0ff', wreck ? 0.2 : 2.0), ox, -5.6, 0.45, { cast: false });
        for (const x of [-3.3, 0, 3.3]) beam([ox + x, -11, -0.8], [ox + x + 1.6, -18, -1.6], 0.5, 0.5, mat.rail);
        beam([ox - 5, -12, -0.8], [ox + 5, -12, -0.8], 0.4, 0.4, mat.rail);
      }
      if (wreck && r() < 0.7) { // the wreck: holes torn through, ribs bare, scorch
        const hx = ox + (r() - 0.5) * 6, hy = -5 - r() * 6;
        B(2.4 + r() * 2, 1.6 + r() * 2, 0.4, mat.black, hx, hy, 0.75, { cast: false });
        for (let q = 0; q < 3; q++) beam([hx - 1.5 + q, hy - 1.2, 0.9], [hx - 1.2 + q * 1.2, hy + 1.6, 1.0 + r()], 0.22, 0.22, mat.steel);
        for (let q = 0; q < 3; q++) B(1.2 + r() * 2, 0.8 + r(), 0.05, mat.burnt, ox + (r() - 0.5) * 8, -2 - r() * 8, 0.95, { cast: false });
      }
    }
  }

  // ------------------------------------------------------------------ a wreckage pile (a crag on a hulk), straight down
  if (c === 'wreck') {
    const plt = (m) => { const x = (r() - 0.5) * 7, z = (r() - 0.5) * 7, s = 1.4 + r() * 2.2, p = plate([[x - s, z - s * 0.5], [x + s * 0.8, z - s * 0.8], [x + s, z + s * 0.4], [x - s * 0.6, z + s * 0.7]], 0.4 + r() * 1.2, 0.25, m, { bevel: 0.04 }); p.rotation.x = (r() - 0.5) * 0.6; p.rotation.z = (r() - 0.5) * 0.6; return p; };
    const dk = M.paint('#4b4f54', { rivets: false }), dk2 = M.paint('#3d4147', { rivets: false });
    // the deck under it scorched
    const sc = M.plain('#1d1b19', 0.95, 0.05); C(5.4, 0.04, sc, 0, 0.02, 0, { seg: 18, cast: false });
    if (v === 'a') { // Plate Heap: buckled hull plates heaped and leaning, a beam across, a dead lamp
      for (let k = 0; k < 9; k++) plt(k % 3 ? dk : k % 2 ? dk2 : mat.accordD);
      beam([-4.6, 0.6, -2 + r() * 2], [4.4, 1.8, 1 + r() * 2], 0.5, 0.5, mat.rail); beam([-2, 0.4, 3.5], [3, 1.2, -3.8], 0.35, 0.35, mat.steel);
      S(0.3, M.plain('#3a2a22', 0.6), 1.6, 1.7, -0.8);
    }
    if (v === 'b') { // Bulkhead Stub: a broken stub of bulkhead with its door frame, twisted girders, plates fallen round it
      const g = new THREE.Group(); g.rotation.y = r() * Math.PI; G.add(g);
      L.box(8.6, 3.4, 0.9, dk, 0, 0, 0, { parent: g, dirt: 0.3 }); L.box(2.4, 2.6, 1.0, mat.black, 0.8, 0.2, 0, { parent: g, dirt: 0 });
      L.box(3.0, 1.2, 0.9, dk2, -2.5, 3.4, 0, { parent: g, dirt: 0 });
      for (let k = 0; k < 4; k++) { const a = -3.6 + k * 2.4; L.beam([a, 0.5, -0.6], [a + (r() - 0.5) * 2, 2.6 + r() * 2, -2.6 - r() * 1.5], 0.3, 0.3, mat.steel, { parent: g }); }
      for (let k = 0; k < 5; k++) plt(k % 2 ? dk2 : dk);
    }
    if (v === 'c') { // Gutted Machine: a burnt-out deck winch on its bed, a crushed cargo pod, cables and plates round it
      const g = new THREE.Group(); g.rotation.y = r() * Math.PI; G.add(g);
      L.box(6.0, 1.0, 4.0, mat.armor, 0, 0, 0, { parent: g, dirt: 0.2 });
      { const gg = new THREE.CylinderGeometry(1.4, 1.4, 3.4, 14); gg.rotateX(Math.PI / 2); L.mesh(gg, mat.burnt, -1.0, 2.2, 0, { parent: g, dirt: 0 }); }
      L.box(2.0, 2.0, 2.6, M.ribbed('#6b4e30'), 2.1, 1.0, 0.2, { parent: g, dirt: 0, ry: 0.3 });
      for (let k = 0; k < 3; k++) L.beam([-3.2, 0.8, -1.8 + k * 1.8], [-5.4 - r(), 0.2, -2.6 + k * 2.6], 0.12, 0.12, mat.black, { parent: g });
      for (let k = 0; k < 5; k++) plt(k % 2 ? dk2 : dk);
    }
  }
  K.settle();
}

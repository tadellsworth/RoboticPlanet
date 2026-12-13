// Tunneler concepts (design canvas only). Top-down, facing +x, orthographic straight down, framed W world units
// across the frame (the Crawler's framing family: 1 px of the 512 frame = W/512 units). No drop shadow.
//   v = a "Auger" (mining-drill tank) | b "Shield" (tracked shield machine) | c "Twin rotor" (twin-rotor miner)
//   f = 0..3  cutter head turned a quarter of its repeat; treads advance a quarter pitch
//   part = robot | brake
//   tod = morning | evening | night (lib.js); evening and night add a cool rim light (?rim= scales it)
import { kit } from './robkit.js';
import { lamp, beacon, earthMat } from './gradekit.js';
export const config = { pad: false, size: 1024 };
export default async function (L) {
  const { THREE, M, TEAM } = L;
  const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a';
  L.seed(4400 + V.charCodeAt(0));
  const R = kit(L, 0, 0), { rect, rr, poly, ext, disc, strip, hazard, track, brake, grime, eye, O } = R, k = R.k;
  const W = +(Q.get('W') || 26), cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100);
  cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  L.useCamera(cam);
  const f = R.f, night = L.TOD === 'night' || L.TOD === 'evening';
  const armor = M.paint('#3a4046'), top = M.paint('#4f565e'), work = M.paint('#a7a397', { rivets: false });
  const ochre = M.paint('#9c7a3c', { rivets: false }), deckP = M.paint('#5a6066', { panelW: 128, panelH: 512 });
  const dark = M.plain('#1a1c1f', 0.7, 0.3), black = M.plain('#08090a', 0.8), glow = M.emit(TEAM, 1.1);
  const steel = M.plain('#626970', 0.3, 0.85), chrome = M.plain('#b9c0c6', 0.25, 0.95), seam = M.plain('#101214', 0.8);
  const haz = hazard('#dca83a'), grille = M.grille('#3d4247'), belt = M.plain('#17181a', 0.9, 0.1);
  const pickM = M.plain('#9aa1a6', 0.3, 0.9), wearM = M.plain('#7b6a55', 0.6, 0.5);
  const em = await earthMat(L, '#8a6a58');
  const P = u => u * 25.6;                                    // world units -> kit px
  const nc = { dirt: 0, cast: false };
  const clod = (x, y, z, s, mat = em) => { const g = new THREE.DodecahedronGeometry(s, 0); g.scale(1, 0.6, 1); L.mesh(g, mat, x, y, z, O({ dirt: 0, ry: L.rnd() * 6 })); };
  // a belt conveyor from (x0,h0) to (x1,h1) along the centreline, width w units, spoil lumps riding on it
  function conveyor(x0, h0, x1, h1, w, o = {}) {
    const z = o.z ?? 0, dx = Math.abs(x1 - x0), dir = Math.sign(x1 - x0) || 1, len = Math.hypot(dx, h1 - h0), a = dir * Math.atan2(h1 - h0, dx);
    const g = L.group(x0, h0, z, 0, R.G); g.rotation.z = a; const X = t => dir * t;
    L.box(len, 0.08, w + 0.24, steel, X(len / 2), -0.12, 0, { parent: g, dirt: 0.2 });
    for (const s of [-1, 1]) L.box(len, 0.2, 0.08, M.paint('#4f565e'), X(len / 2), -0.1, s * (w / 2 + 0.12), { parent: g, dirt: 0.5 });
    L.box(len, 0.04, w, belt, X(len / 2), -0.02, 0, { parent: g, dirt: 0 });
    for (let x = 0.3; x < len; x += 0.62) L.box(0.05, 0.02, w, M.plain('#2c2e31', 0.8), X((x + f * 0.155) % len), 0.02, 0, { parent: g, dirt: 0, cast: false });
    for (let i = 0; i < (o.lumps ?? 16); i++) { const t = L.rnd(); const gg = new THREE.DodecahedronGeometry(0.1 + L.rnd() * 0.16, 0); gg.scale(1, 0.6, 1); L.mesh(gg, em, X((t * len + f * 0.155) % len), 0.08, (L.rnd() - 0.5) * w * 0.7, { parent: g, dirt: 0 }); }
    L.hcyl(0.2, w + 0.3, chrome, X(len), -0.05, 0, { axis: 'z', parent: g, dirt: 0 });
    L.box(0.5, 0.5, w + 0.4, M.paint('#4f565e'), X(len - 0.1), -0.15, 0, { parent: g, dirt: 0.4 });
    return g;
  }
  function legs(x, h, zs) { for (const z of zs) R.beamL([x, 0.5, z], [x, h, z], 0.14, 0.14, steel); }

  if (V === 'a') {
    // ---- A: AUGER. A squat armoured tank on wide treads pushing one huge conical auger ----
    for (const y of [-92, 92]) track(-200, 104, y, 48, 0.58, { pitch: 0.36, cleatW: 1 });
    for (const s of [-1, 1]) {
      ext(rr(-196, s < 0 ? -122 : 112, 296, 10, 3), 1.18, 0.1, top, { bevel: 0.03 });
      strip(-180, s * 117, 80, s * 117, 2.4, 1.29, 0.02, glow);
    }
    ext(poly([[110, -70], [100, -80], [-196, -80], [-206, -70], [-206, 70], [-196, 80], [100, 80], [110, 70]]), 0.45, 0.8, armor, { bevel: 0.1 });
    grime(-206, -80, 316, 160, 1.26, 1.0, 7);
    // drive collar: a heavy ring housing the auger's gearbox
    ext(poly([[150, -66], [134, -84], [86, -84], [86, 84], [134, 84], [150, 66]]), 0.5, 1.75, top, { bevel: 0.12 });
    ext(poly([[148, -60], [148, 60], [140, 60], [140, -60]]), 2.24, 0.04, haz, { bevel: 0.01 });
    for (let x = 96; x <= 128; x += 8) rect(x, -54, 4, 108, 2.26, 0.01, black, nc);
    grime(86, -84, 64, 168, 2.27, 0.9, 3);
    // the auger: a long cone with a two-start flight and picks along it
    const x0 = P(0) + 150, ax0 = x0 * k, ax1 = ax0 + 5.4, R0 = 2.6, Rt = 0.25, hc = R0 + 0.12;
    const cone = new THREE.CylinderGeometry(Rt, R0, ax1 - ax0, 48, 8); cone.rotateZ(-Math.PI / 2);
    const coneM = M.paint('#5d5a52', { panelW: 64, panelH: 512 });
    const cg = L.group(ax0 + (ax1 - ax0) / 2, hc, 0, 0, R.G); const turn = f * Math.PI / 4;
    const cm = L.mesh(cone, coneM, 0, 0, 0, { parent: cg, dirt: 0.2 }); cm.rotation.x = turn;
    const turns = 2.6;
    for (const s of [0, 1]) {
      const pts = [];
      for (let i = 0; i <= 120; i++) { const t = i / 120, r = R0 + (Rt - R0) * t + 0.1, th = turns * 2 * Math.PI * t + s * Math.PI + turn;
        pts.push([ax0 + (ax1 - ax0) * t + R.G.position.x, hc + r * Math.cos(th), r * Math.sin(th)]); }
      L.pipe(pts, 0.11, wearM, { parent: undefined });
      for (let i = 2; i <= 118; i += 5) { const [px, py, pz] = pts[i]; const c = new THREE.ConeGeometry(0.09, 0.32, 6); const mm = L.mesh(c, pickM, px, py, pz, { dirt: 0 });
        mm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, py - hc, pz).normalize()); }
    }
    const tip = new THREE.ConeGeometry(0.32, 0.9, 16); tip.rotateZ(-Math.PI / 2); L.mesh(tip, chrome, ax1 + 0.4, hc, 0, O({ dirt: 0 }));
    // cab, offset to the left side, with the sensor slit; engine deck with grilles on the right
    ext(poly([[76, -76], [70, -80], [8, -80], [2, -74], [2, -18], [8, -12], [70, -12], [76, -18]]), 1.2, 1.0, armor, { bevel: 0.08 });
    ext(poly([[80, -78], [6, -82], [0, -76], [0, -14], [6, -10], [80, -14]]), 2.2, 0.08, work, { bevel: 0.03 });
    grime(0, -82, 80, 72, 2.29, 0.6, 9);
    ext(poly([[81, -70], [84, -56], [84, -34], [81, -20], [78, -22], [80, -34], [80, -56], [78, -68]]), 2.18, 0.1, eye(TEAM, 1.4, 0.36), { bevel: 0.01, cast: false });
    beacon(L, R, 30, -46, 2.3);
    ext(rr(-6, 6, 80, 64, 6), 1.2, 0.4, top, { bevel: 0.05 }); ext(rr(2, 14, 64, 48, 4), 1.6, 0.02, grille, { bevel: 0.005 });
    // spoil hopper behind the cab, heaped with earth
    ext(poly([[-14, -66], [-104, -66], [-104, 66], [-14, 66]]), 1.2, 0.7, M.paint('#5a6066'), { bevel: 0.06 });
    rect(-98, -60, 78, 120, 1.89, 0.04, M.plain('#2a2420', 0.9), nc);
    for (let i = 0; i < 26; i++) clod((-30 - L.rnd() * 66) * k, 1.95 + L.rnd() * 0.15, (L.rnd() - 0.5) * 100 * k, 0.12 + L.rnd() * 0.18);
    // the spoil conveyor out the back, rising to a discharge head
    conveyor(-108 * k, 1.5, -262 * k, 2.6, 1.0);
    legs(-236 * k, 2.4, [-0.6, 0.6]);
    // exhaust stacks and work lights
    for (const y of [56, 70]) { L.cyl(4 * k, 0.9, M.plain('#2a2c30', 0.5, 0.6), -170 * k, 1.2, y * k, O()); disc(-170, y, 3, 2.1, 0.03, black); }
    lamp(L, R, 150, -74, 2.26, { r: 4 }); lamp(L, R, 150, 74, 2.26, { r: 4 }); lamp(L, R, 82, -4, 2.3, { r: 3 });
    for (const y of [-74, 66]) rect(-208, y, 4, 8, 0.7, 0.3, glow, nc);
    brake(-208, -40, 5, 9, 0.9); brake(-208, 31, 5, 9, 0.9);
  } else if (V === 'b') {
    // ---- B: SHIELD. A long steel drum on tracks behind a domed, spoked cutter head; lining segments on the back deck ----
    for (const y of [-100, 100]) track(-232, 120, y, 46, 0.55, { pitch: 0.36, cleatW: 1 });
    ext(poly([[124, -84], [-238, -84], [-238, 84], [124, 84]]), 0.4, 0.55, armor, { bevel: 0.08 });
    for (const s of [-1, 1]) { ext(rr(-234, s < 0 ? -128 : 118, 352, 10, 3), 1.14, 0.1, top, { bevel: 0.03 }); strip(-220, s * 123, 100, s * 123, 2.4, 1.25, 0.02, glow); }
    // the shield drum
    const Rs = 3.55, hc = Rs + 0.25, sx0 = -40 * k, sx1 = 168 * k;
    const drumM = M.paint('#5a6066', { panelW: 512, panelH: 96 });
    L.hcyl(Rs, sx1 - sx0, drumM, (sx0 + sx1) / 2, hc, 0, { axis: 'x', seg: 64, parent: R.G, dirt: 0.4 });
    for (const x of [-30, 40, 110]) L.hcyl(Rs + 0.06, 0.18, top, x * k, hc, 0, { axis: 'x', seg: 64, parent: R.G, dirt: 0.3 });
    L.box(sx1 - sx0 - 0.4, 0.04, 0.1, glow, (sx0 + sx1) / 2, hc + Rs - 0.01, 0, O(nc));
    L.hcyl(Rs + 0.14, 0.36, haz, sx1 - 0.18, hc, 0, { axis: 'x', seg: 64, parent: R.G, dirt: 0.2 });
    grime(-40, -90, 208, 180, hc + Rs + 0.02, 0.8, 11);
    // the cutter head: a shallow dome, six spokes with disc cutters, turning
    const dg = L.group(sx1 + 0.1, hc, 0, 0, R.G); const turn = f * Math.PI / 12;
    const domeR = 4.1, cap = Math.asin(Rs * 1.08 / domeR);
    const dome = new THREE.SphereGeometry(domeR, 64, 24, 0, Math.PI * 2, 0, cap); dome.rotateZ(-Math.PI / 2);
    const off = -domeR * Math.cos(cap);
    const dm = L.mesh(dome, M.paint('#6f6c62', { panelW: 128, panelH: 128 }), off, 0, 0, { parent: dg, dirt: 0.3 }); dm.rotation.x = turn;
    for (let s = 0; s < 6; s++) {
      const th = turn + s * Math.PI / 3, pts = [];
      for (let i = 0; i <= 10; i++) { const a = cap * i / 10, r = domeR * Math.sin(a), x = off + domeR * Math.cos(a) + 0.08; pts.push([x, r * Math.cos(th), r * Math.sin(th)]); }
      for (let i = 0; i < 10; i++) { const m = L.beam(pts[i], pts[i + 1], 0.5, 0.26, ochre, { parent: dg }); dg.updateMatrixWorld(true); m.lookAt(dg.localToWorld(new THREE.Vector3(...pts[i + 1]))); }
      for (let i = 2; i <= 10; i += 2) { const [px, py, pz] = pts[i]; const c = L.hcyl(0.22, 0.12, pickM, px + 0.12, py, pz, { axis: 'x', parent: dg, dirt: 0 }); }
      const [ex, ey, ez] = pts[10]; L.box(0.3, 0.3, 0.3, haz, ex, ey - 0.15, ez, { parent: dg, dirt: 0 });
    }
    L.hcyl(0.7, 0.4, chrome, off + domeR + 0.1, 0, 0, { axis: 'x', parent: dg, dirt: 0 });
    // the back-up gantry: lining segments stacked, the erector, the conveyor out the back
    ext(rr(-236, -80, 190, 160, 8), 0.95, 0.25, deckP, { bevel: 0.04 });
    const seg = M.rough('#a9a397');
    for (let i = 0; i < 3; i++) { const g = new THREE.CylinderGeometry(3.1, 3.1, 0.9, 40, 1, true, 1.5 * Math.PI - 0.85, 1.7); g.rotateZ(-Math.PI / 2);
      const mt = seg.clone(); mt.side = THREE.DoubleSide; L.mesh(g, mt, (-210 + i * 40) * k, -1.4 + i * 0.06, 0, O({ dirt: 0.6 })); }
    for (const s of [-1, 1]) L.box(150 * k, 0.12, 0.12, steel, -150 * k, 2.0, s * 2.2, O());
    for (const x of [-220, -160, -100]) for (const s of [-1, 1]) R.beamL([x * k, 1.2, s * 2.2], [x * k, 2.0, s * 2.2], 0.12, 0.12, steel);
    conveyor(-30 * k, 2.4, -268 * k, 3.1, 0.9);
    // work lights ring the shield's front collar; beacon and a rooftop eye
    for (const s of [-1, 1]) { lamp(L, R, 160, s * 70, hc + 2.6, { r: 4 }); lamp(L, R, 160, s * 112, 1.3, { r: 3.2 }); }
    beacon(L, R, 10, 0, hc + Rs);
    ext(poly([[150, -16], [158, -8], [158, 8], [150, 16], [146, 14], [150, 6], [150, -6], [146, -14]]), hc + Rs - 0.05, 0.1, eye(TEAM, 1.4, 0.36), { bevel: 0.01, cast: false });
    for (const y of [-80, 72]) rect(-240, y, 4, 8, 0.7, 0.3, glow, nc);
    brake(-240, -40, 5, 9, 0.9); brake(-240, 31, 5, 9, 0.9);
  } else {
    // ---- C: TWIN ROTOR. A wide, low miner; two counter-turning toothed rotors cut the face; a chain conveyor runs back ----
    for (const y of [-96, 96]) track(-216, 70, y, 54, 0.52, { pitch: 0.34, cleatW: 1 });
    for (const s of [-1, 1]) { ext(rr(-212, s < 0 ? -130 : 120, 280, 10, 3), 1.05, 0.1, top, { bevel: 0.03 }); strip(-196, s * 125, 50, s * 125, 2.4, 1.16, 0.02, glow); }
    ext(poly([[86, -76], [76, -88], [-210, -88], [-222, -76], [-222, 76], [-210, 88], [76, 88], [86, 76]]), 0.4, 0.62, armor, { bevel: 0.08 });
    grime(-222, -88, 308, 176, 1.03, 1.0, 17);
    // the front boom carrying both rotors
    ext(poly([[150, -118], [96, -126], [70, -96], [70, 96], [96, 126], [150, 118], [160, 0]]), 0.9, 0.5, ochre, { bevel: 0.07 });
    ext(poly([[154, -110], [158, -60], [158, 60], [154, 110], [148, 110], [152, 60], [152, -60], [148, -110]]), 1.4, 0.03, haz, { bevel: 0.01 });
    grime(70, -126, 90, 252, 1.41, 0.8, 23);
    // gathering apron and chain conveyor down the middle
    ext(poly([[226, -40], [160, -26], [160, 26], [226, 40]]), 0.08, 0.14, steel, { bevel: 0.03 });
    rect(-200, -16, 380, 32, 0.98, 0.03, belt, { dirt: 0 });
    for (let x = -196; x < 176; x += 14) rect(x + (f * 3.5) % 14, -16, 3, 32, 1.01, 0.02, steel, nc);
    for (let i = 0; i < 18; i++) clod(((-190 + L.rnd() * 360)) * k, 1.08, (L.rnd() - 0.5) * 22 * k, 0.1 + L.rnd() * 0.12);
    // the two rotors: heavy discs with arms and tooth rings, counter-rotating (left clockwise, right anticlockwise)
    for (const s of [-1, 1]) {
      const g = L.group(206 * k, 0.15, s * 66 * k, 0, R.G); g.rotation.y = -s * f * Math.PI / 16;
      L.cyl(2.45, 0.55, M.paint('#4b4a44', { panelW: 128, panelH: 128 }), 0, 0.05, 0, { parent: g, seg: 64, dirt: 0.3 });
      L.cyl(2.65, 0.25, steel, 0, 0.05, 0, { parent: g, seg: 64, dirt: 0.2, rTop: 2.55 });
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; L.box(4.4, 0.24, 0.5, M.paint('#3f4449', { rivets: false }), 0, 0.6, 0, { parent: g, ry: a, dirt: 0.2 }); }
      for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = 2.62; const c = new THREE.ConeGeometry(0.16, 0.5, 6); c.rotateZ(-Math.PI / 2);
        const m = L.mesh(c, pickM, Math.cos(a) * r, 0.25, Math.sin(a) * r, { parent: g, dirt: 0 }); m.rotation.y = -a + s * 0.5; }
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, r = 1.6; L.cyl(0.14, 0.32, pickM, Math.cos(a) * r, 0.6, Math.sin(a) * r, { parent: g, dirt: 0 }); }
      L.cyl(0.62, 0.5, haz, 0, 0.6, 0, { parent: g, dirt: 0 }); L.cyl(0.3, 0.12, chrome, 0, 1.1, 0, { parent: g, dirt: 0 });
    }
    // cab across the left front, pale roof, the eye; power pack behind; conveyor out the back
    ext(poly([[64, -84], [58, -90], [10, -90], [4, -84], [4, -30], [10, -24], [58, -24], [64, -30]]), 1.0, 0.95, armor, { bevel: 0.08 });
    ext(poly([[68, -88], [8, -92], [2, -86], [2, -26], [8, -22], [68, -26]]), 1.95, 0.08, work, { bevel: 0.03 });
    ext(poly([[69, -80], [72, -66], [72, -46], [69, -32], [66, -34], [68, -46], [68, -66], [66, -78]]), 1.93, 0.1, eye(TEAM, 1.4, 0.36), { bevel: 0.01, cast: false });
    beacon(L, R, 32, -56, 2.03);
    ext(rr(-150, 24, 150, 60, 6), 1.0, 0.7, top, { bevel: 0.06 }); ext(rr(-140, 32, 130, 44, 4), 1.7, 0.02, grille, { bevel: 0.005 });
    ext(rr(-150, -84, 150, 60, 6), 1.0, 0.55, M.paint('#5a6066'), { bevel: 0.06 });
    for (let x = -140; x < -10; x += 18) rect(x, -78, 8, 48, 1.56, 0.01, black, nc);
    grime(-150, -84, 150, 168, 1.72, 0.7, 31);
    for (const y of [40, 54]) { L.cyl(4 * k, 0.7, M.plain('#2a2c30', 0.5, 0.6), -172 * k, 1.0, y * k, O()); disc(-172, y, 3, 1.7, 0.03, black); }
    conveyor(-196 * k, 1.1, -300 * k, 2.4, 0.8);
    legs(-280 * k, 2.25, [-0.45, 0.45]);
    lamp(L, R, 160, -118, 1.42, { r: 4 }); lamp(L, R, 160, 118, 1.42, { r: 4 }); lamp(L, R, 70, -18, 2.03, { r: 3 });
    for (const y of [-80, 72]) rect(-224, y, 4, 8, 0.65, 0.3, glow, nc);
    brake(-224, -40, 5, 9, 0.85); brake(-224, 31, 5, 9, 0.85);
  }
  // Evening and night: a cool low rim light from ahead and behind, so the dark hull's edges still read on a dark map
  // (the big hull sits beyond the reach of its own lamps' light, which lights the smaller robots' hulls)
  if (night) {
    const rk = +(Q.get('rim') || 1) * (L.TOD === 'night' ? 2.1 : 1.3);
    for (const [x, z, i] of [[10, -8, 1.1], [-10, 8, 0.6]]) { const rim = new THREE.DirectionalLight(0xa9c2ff, i * rk); rim.position.set(x, 4.5, z); L.getScene().add(rim); }
  }
  R.finish();
}

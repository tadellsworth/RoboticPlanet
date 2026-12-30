// Grow lights for the caves (BDEFS.grovelight, BDEFS.farmlight): plants underground, under lamps.
//   ?k=grove  stalks for Fiber, under violet lamps     ?k=farm  plowed farm ground for Bio Farms, under sun-colored lamps
//   ?v=a|b|c  the three looks shown to the owner
import { power } from './powerkit.js';
export default function (L) {
  const { box, cyl, hcyl, beam, pipe, hoop, pointLight, ao, sphere, mesh, rnd, M, ACCENT, THREE } = L;
  const Q = new URLSearchParams(location.search), kind = Q.get('k') || 'grove', v = Q.get('v') || 'a', grove = kind === 'grove';
  L.seed(grove ? 5120 : 6230);
  const nc = { dirt: 0, cast: false }, K = power(L);
  const gun = M.paint('#50565c'), gunD = M.paint('#3a3f45', { rivets: false }), off = M.paint('#c9c5ba'), steel = M.steel, conc = M.rough('#8f887c');
  const soil = M.plain('#33231a', 0.98), ridge = M.plain('#4a3324', 0.98), led = M.emit(ACCENT, 3.4), ledS = M.emit(grove ? '#ffd6f6' : '#fff6dc', 2.6);
  const greens = ['#4f9a43', '#6dbb55', '#38782f', '#8acb62'].map((c) => M.plain(c, 0.75));
  // a clump of stalks: tall leaning canes with a tuft
  function stalk(x, y, z, h) {
    for (let i = 0; i < 4; i++) {
      const a = rnd() * 6.28, r = 0.05 + rnd() * 0.12, hh = h * (0.75 + rnd() * 0.35), tx = x + Math.cos(a) * (r + hh * 0.13), tz = z + Math.sin(a) * (r + hh * 0.13), m = greens[(rnd() * 4) | 0];
      beam([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [tx, y + hh, tz], 0.055, 0.055, m, { dirt: 0 });
      for (let q = 0; q < 3; q++) { const g = new THREE.ConeGeometry(0.06, 0.4, 5); g.translate(0, 0.17, 0); mesh(g, m, tx, y + hh * (0.62 + q * 0.18), tz, { dirt: 0, rx: (rnd() - 0.5) * 1.9, rz: (rnd() - 0.5) * 1.9 }); }
    }
  }
  function sprout(x, y, z, s) { for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(0.075 * s, 0.42 * s, 5); g.translate(0, 0.2 * s, 0); mesh(g, greens[(rnd() * 4) | 0], x, y, z, { dirt: 0, rx: Math.cos(i * 1.26) * 0.6, rz: Math.sin(i * 1.26) * 0.6 }); } }
  // a lamp panel: dark body, LED rows underneath and a lit edge the camera sees
  function panel(x, y, z, w, d) {
    box(w, 0.13, d, gunD, x, y, z, { dirt: 0 }); box(w - 0.1, 0.05, d - 0.1, led, x, y - 0.05, z, nc);
    box(w + 0.04, 0.07, 0.05, led, x, y + 0.02, z + d / 2 + 0.02, nc);
    for (let q = -w / 2 + 0.16; q < w / 2 - 0.08; q += 0.2) box(0.05, 0.09, d - 0.16, steel, x + q, y + 0.13, z, nc); // (cooling fins)
  }
  // a bed: curb, soil, plowed ridges
  function bed(x, z, w, d, y = 0) {
    box(w + 0.24, 0.32, d + 0.24, conc, x, y, z, { dirt: 0.4 }); box(w, 0.06, d, soil, x, y + 0.3, z, nc);
    for (let q = -d / 2 + 0.2; q < d / 2 - 0.05; q += 0.4) { const g = new THREE.CylinderGeometry(0.13, 0.13, w - 0.1, 8); g.rotateZ(Math.PI / 2); mesh(g, ridge, x, y + 0.34, z + q, nc); }
    ao(x, z, w + 0.24, d + 0.24, 0.5);
  }
  function tank(x, z, r = 0.6, h = 1.9) { cyl(r, h, off, x, 0, z, { seg: 28 }); for (const q of [0.35, 0.75]) hoop(r + 0.02, 0.04, steel, x, h * q, z); cyl(r + 0.03, 0.1, gun, x, h, z, { dirt: 0 }); hoop(r + 0.04, 0.03, K.glow, x, h + 0.08, z, nc); ao(x, z, r * 2, r * 2, 0.5); }

  if (grove && v === 'a') { // lamp gantry: two tall beds of stalks under a double row of hanging panels
    for (const z of [-2.1, 0.6]) { bed(-0.4, z, 6.6, 1.7); for (let x = -3.4; x < 2.8; x += 0.5) for (const d of [-0.42, 0.42]) stalk(x, 0.34, z + d, 1.8 + rnd() * 0.5); }
    for (const x of [-4.1, 3.3]) { for (const z of [-3.3, 1.8]) box(0.24, 3.9, 0.24, gun, x, 0, z); box(0.24, 0.26, 5.35, gun, x, 3.8, -0.75); K.strip(5.2, x + 0.14, 3.95, -0.75, Math.PI / 2); }
    for (const z of [-2.1, 0.6]) { box(7.5, 0.14, 0.14, steel, -0.4, 3.95, z); for (const x of [-3.0, -0.4, 2.2]) { panel(x, 3.25, z, 2.1, 0.75); for (const d of [-0.8, 0.8]) beam([x + d, 3.4, z], [x + d, 3.95, z], 0.04, 0.04, steel, nc); } pointLight(ACCENT, 20, -0.4, 2.7, z + 0.5, 6); }
    tank(-3.4, 3.4); K.transformer(3.4, 3.4, 0); K.junction(1.8, 3.2, 0); pipe([[-2.8, 0.3, 3.4], [-0.4, 0.3, 3.4], [-0.4, 0.3, 1.6]], 0.09, steel);
  } else if (grove && v === 'b') { // tower farm: round decks of stalks round a lit column
    cyl(3.5, 0.4, conc, -0.3, 0, -0.4, { seg: 48 }); ao(-0.3, -0.4, 7, 7, 0.5);
    cyl(0.42, 6.6, led, -0.3, 0.4, -0.4, { seg: 24, ...nc });
    for (let q = 0; q < 8; q++) { const a = q / 8 * 6.28; box(0.09, 6.6, 0.09, gunD, -0.3 + Math.cos(a) * 0.47, 0.4, -0.4 + Math.sin(a) * 0.47, nc); }
    [[0.4, 3.25], [2.4, 2.45], [4.4, 1.7]].forEach(([y, r], n) => {
      if (n) cyl(r, 0.22, gun, -0.3, y, -0.4, { seg: 40 });
      cyl(r - 0.12, 0.05, soil, -0.3, y + (n ? 0.22 : 0.02), -0.4, { seg: 40, ...nc }); hoop(r, 0.07, n ? led : K.glow, -0.3, y + 0.05, -0.4, nc);
      const c = Math.round(r * 7); for (let q = 0; q < c; q++) { const a = q / c * 6.28 + n; for (const s of [0.85, 0.6]) if (s > 0.7 || q % 2) stalk(-0.3 + Math.cos(a) * r * s, y + 0.2, -0.4 + Math.sin(a) * r * s, 1.0 + rnd() * 0.35); }
      pointLight(ACCENT, 14, -0.3, y + 1.4, -0.4 + r * 0.8, 5);
    });
    cyl(0.95, 0.25, gun, -0.3, 7.0, -0.4, { seg: 32 }); hoop(0.95, 0.06, led, -0.3, 7.05, -0.4, nc); K.beacon(-0.3, 7.5, -0.4);
    tank(3.7, -3.4, 0.55, 2.2); K.transformer(3.4, 3.5, 0); K.flood(-4.2, 3.8, 2.3, 0.5);
  } else if (grove) { // glasshouse: a long vault of glass, violet inside, stalks to the roof
    const GL = 7.4, GR = 2.35, gz = -0.9; box(GL + 0.4, 0.4, 2 * GR + 0.4, conc, -0.2, 0, gz); ao(-0.2, gz, GL + 0.4, 2 * GR + 0.4, 0.5);
    for (const d of [-1.35, 0, 1.35]) { box(GL - 0.5, 0.2, 0.9, soil, -0.2, 0.4, gz + d, nc); for (let x = -3.4; x < 3.1; x += 0.46) stalk(x, 0.6, gz + d, 1.3 + rnd() * 0.3 + (d ? 0 : 0.4)); }
    for (const d of [-0.75, 0.75]) box(GL - 0.5, 0.1, 0.16, led, -0.2, 2.35, gz + d, nc);
    for (const x of [-2.4, 0, 2.2]) pointLight(ACCENT, 20, x, 2.0, gz + 0.6, 5);
    const glass = new THREE.MeshPhysicalMaterial({ color: '#f0e2ff', roughness: 0.05, transparent: true, opacity: 0.15, clearcoat: 1, depthWrite: false });
    const g = new THREE.CylinderGeometry(GR, GR, GL, 40, 1, true, Math.PI / 2, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2); mesh(g, glass, -0.2, 0.4, gz, nc);
    for (let q = 0; q <= 6; q++) mesh(new THREE.TorusGeometry(GR, 0.06, 8, 40, Math.PI), gunD, -0.2 - GL / 2 + q * GL / 6, 0.4, gz, { ry: Math.PI / 2, dirt: 0 });
    beam([-0.2 - GL / 2, 0.4 + GR, gz], [-0.2 + GL / 2, 0.4 + GR, gz], 0.1, 0.1, gunD); K.strip(GL, -0.2, 0.4 + GR + 0.08, gz); K.strip(GL + 0.3, -0.2, 0.36, gz + GR + 0.22);
    tank(-3.4, 3.3); K.transformer(3.4, 3.4, 0); box(1.6, 1.5, 1.2, off, 0.4, 0, 3.2); box(1.7, 0.12, 1.3, gun, 0.4, 1.5, 3.2, { dirt: 0 }); box(0.9, 0.4, 0.05, led, 0.4, 0.8, 3.82, nc);
  } else if (v === 'a') { // sun disk: a round plowed bed under one big round lamp on a bent arm
    cyl(3.7, 0.3, conc, -0.3, 0, -0.2, { seg: 56 }); cyl(3.5, 0.05, soil, -0.3, 0.28, -0.2, { seg: 56, ...nc }); ao(-0.3, -0.2, 7.4, 7.4, 0.5); hoop(3.7, 0.04, K.glow, -0.3, 0.3, -0.2, nc);
    for (const r of [0.9, 1.35, 1.8, 2.25, 2.7, 3.15]) { hoop(r, 0.12, ridge, -0.3, 0.33, -0.2, nc); const n = Math.round(r * 9); for (let q = 0; q < n; q++) { const a = q / n * 6.28; sprout(-0.3 + Math.cos(a) * r, 0.4, -0.2 + Math.sin(a) * r, 0.8 + rnd() * 0.3); } }
    pipe([[-3.6, 0, -3.4], [-3.6, 4.2, -3.4], [-2.6, 5.4, -2.6], [-0.3, 5.6, -0.8]], 0.2, gun); box(1.2, 0.5, 1.2, gun, -3.6, 0, -3.4);
    cyl(1.55, 0.3, gunD, -0.3, 5.0, -0.8, { seg: 48, dirt: 0 }); cyl(1.45, 0.08, led, -0.3, 4.93, -0.8, { seg: 48, ...nc }); hoop(1.57, 0.09, led, -0.3, 5.05, -0.8, nc); for (const r of [0.5, 0.95]) hoop(r, 0.04, steel, -0.3, 5.32, -0.8, nc);
    pointLight(ACCENT, 60, -0.3, 4.2, -0.4, 9); K.transformer(3.7, 3.5, 0); tank(3.9, -3.4, 0.5, 1.7);
  } else if (v === 'b') { // field rig: plowed strips under a lamp truss on wheels, like a pivot sprinkler
    bed(-0.1, -0.2, 7.6, 6.0); for (let z = -2.95; z < 2.7; z += 0.4) for (let x = -3.6; x < 3.6; x += 0.42) if (Math.abs(z + 0.1) > 0.35) sprout(x + rnd() * 0.08, 0.42, z, 0.75 + rnd() * 0.35);
    for (const x of [-4.2, 4.0]) { beam([x, 0.3, -1.0], [x, 3.2, -0.1], 0.16, 0.16, gun); beam([x, 0.3, 0.8], [x, 3.2, -0.1], 0.16, 0.16, gun); for (const z of [-1.0, 0.8]) hcyl(0.34, 0.26, M.plain('#1c1c1e', 0.9), x, 0.34, z, { axis: 'x' }); }
    for (const [y, z] of [[3.2, -0.1], [3.7, -0.35], [3.7, 0.15]]) beam([-4.2, y, z], [4.0, y, z], 0.09, 0.09, steel);
    for (let x = -4.1; x < 3.9; x += 0.68) { beam([x, 3.2, -0.1], [x + 0.34, 3.7, -0.35], 0.05, 0.05, steel, nc); beam([x + 0.34, 3.7, 0.15], [x + 0.68, 3.2, -0.1], 0.05, 0.05, steel, nc); }
    for (const x of [-3.1, -1.1, 0.9, 2.9]) { panel(x, 2.8, -0.1, 1.7, 1.5); pointLight(ACCENT, 16, x, 2.3, 0.3, 5); }
    K.strip(8.0, -0.1, 3.76, 0.22); K.transformer(3.6, 3.9, 0); K.beacon(-4.2, 3.9, -0.1);
  } else { // stadium: a plowed square, four lamp banks at the corners, a soil mixer
    bed(-0.3, -0.5, 5.8, 5.4); for (let z = -2.95; z < 2.1; z += 0.4) for (let x = -2.95; x < 2.5; x += 0.42) sprout(x, 0.42, z, 0.75 + rnd() * 0.35);
    for (const [x, z] of [[-3.9, -3.9], [3.4, -3.9], [-3.9, 2.8], [3.4, 2.8]]) { box(0.6, 0.3, 0.6, conc, x, 0, z); cyl(0.13, 4.6, gun, x, 0.3, z, { seg: 14 }); const s = x < 0 ? 1 : -1, t = z < 0 ? 1 : -1; panel(x + s * 0.55, 4.7, z + t * 0.3, 1.7, 1.0); box(1.5, 0.75, 0.1, gunD, x + s * 0.2, 4.95, z, { dirt: 0 }); for (const q of [-0.45, 0, 0.45]) cyl(0.17, 0.05, ledS, x + s * 0.2 + q, 5.3, z + 0.08, { seg: 14, ...nc }); pointLight(ACCENT, 20, x + s * 1.2, 3.9, z + t, 6); hoop(0.16, 0.03, K.glow, x, 1.6, z, nc); }
    cyl(0.85, 1.7, off, -1.6, 0.5, 3.8, { seg: 30 }); { const g = new THREE.CylinderGeometry(1.0, 0.5, 0.8, 4); g.rotateY(Math.PI / 4); mesh(g, gun, -1.6, 2.6, 3.8, { dirt: 0.3 }); } box(1.1, 0.05, 1.1, soil, -1.6, 2.97, 3.8, nc); beam([-0.8, 0.8, 3.8], [0.9, 0.5, 3.4], 0.4, 0.14, gun); K.transformer(3.4, 4.0, 0);
  }
  if (!(grove && v === 'b')) { K.flood(grove ? 0.9 : 4.4, grove ? 4.2 : 1.6, 2.1, -0.4); K.beacon(-4.3, 0.6, 4.2); }
}

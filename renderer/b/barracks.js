// Barracks: three concepts for the owner's design canvas (not installed). A cheap, unarmed staging hall that houses
// 25 warbots at the front. It must read as NOT a fortress (no guns, no turrets, no thick walls) and stay easy to tell
// from the Outpost, Keep, Bunker, Depot and Repair Station by silhouette.
//   v=a  "Prefab Hall": a long, low hall of shipped container modules joined end to end, a tall vehicle-bay module
//        with a roll-up door at its left end, rows of small lit windows, roof vents and a cable tray along the roof.
//   v=b  "Hangar": a low arched (quonset) steel hangar, its wide bay door half up on a charging rack, floodlights.
//   v=c  "Rack Yard": an open-sided shelter under a light roof of team panels and clear sheeting over two rows of
//        warbot docking racks, a small command cabin at the left end and a fenced yard in front.
// House style: the shared 10 x 10 pad and 57-degree camera, military armour grey and gunmetal, hazard stripes on
// edges, team colour only on light strips, lamps and roof panels, the powered-realism layer (b/powerkit.js) and ochre
// dust at the foot of the walls. hero=1 renders a larger 3/4 presentation view (1600 px, compose_any.py).
import { power } from './powerkit.js';

const Q = new URLSearchParams(location.search);
const HERO = Q.get('hero') === '1';
export const config = HERO ? { size: 1600 } : {};

export default function (L) {
  const { box, cyl, hcyl, beam, pipe, sphere, group, mesh, ao, pointLight, mark, M, THREE, TEAM } = L;
  const v = Q.get('v') || 'a';
  L.seed({ a: 811, b: 823, c: 829 }[v] || 811);
  const P = power(L), nc = { dirt: 0, cast: false };
  const NB = L.TOD === 'night' ? 2.2 : L.TOD === 'evening' ? 1.6 : 1;
  const armor = M.paint('#4c5258'), plate = M.paint('#5a5f63'), gun = M.paint('#3f4449', { rivets: false });
  const shade = (h, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
  // roof panels a shade deeper than the light strips, so they hold their colour in the sun
  const teamRoof = M.paint(/^#ff5a6e$/i.test(TEAM) ? '#d23e50' : shade(TEAM, 0.78), { rivets: false, rough: 0.85, metal: 0.1 }), corr = M.ribbed('#535a60'), corrD = M.ribbed('#474d53');

  // ---------------------------------------------------------------- shared pieces
  // ochre dust drifted against the foot of a footprint (a lit decal, so it darkens at night like the pad)
  function dust(x, z, w, d, a = 0.6, spread = 0.8) {
    const W = w + spread * 2, D = d + spread * 2, n = 256, nx = n, ny = Math.max(32, Math.round(n * D / W));
    const c = document.createElement('canvas'); c.width = nx; c.height = ny; const g = c.getContext('2d'), id = g.createImageData(nx, ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const px = (i / nx - 0.5) * W, pz = (j / ny - 0.5) * D;
      const ox = Math.max(0, Math.abs(px) - w / 2), oz = Math.max(0, Math.abs(pz) - d / 2), dd = Math.hypot(ox, oz);
      const n1 = Math.sin(px * 7.1 + pz * 3.3) * 0.5 + Math.sin(px * 2.3 - pz * 5.7) * 0.5;
      let al = Math.max(0, 1 - dd / spread) ** 1.6 * (0.75 + 0.25 * n1) * (0.85 + 0.3 * L.rnd());
      const k = (j * nx + i) * 4; id.data[k] = 168; id.data[k + 1] = 118; id.data[k + 2] = 66; id.data[k + 3] = Math.max(0, Math.min(255, al * 255 * a));
    }
    g.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(W, D); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1 }));
    m.position.set(x, 0.008, z); m.userData.decal = true; m.renderOrder = 2; m.receiveShadow = true; L.getRoot().add(m);
  }
  // a floodlight on a pole aimed by ry (the way a box turned by ry faces), throwing a pool on the pad
  function flood(x, z, h, ry, reach = 1.8, y0 = 0) {
    cyl(0.05, h, P.steelD, x, y0, z, { seg: 10, dirt: 0.3 });
    const g = group(x, y0 + h, z, ry), t = new THREE.Group(); t.rotation.x = 0.5; g.add(t);
    box(0.42, 0.26, 0.18, P.steel, 0, -0.13, 0.03, { parent: t, dirt: 0 }); box(0.36, 0.2, 0.03, P.white, 0, -0.1, 0.13, { parent: t, ...nc });
    pointLight('#fff1d6', 3.2 * NB, x + Math.sin(ry) * reach, 0.9 + y0 * 0.4, z + Math.cos(ry) * reach, 4.6);
  }
  // a strip of team light along a straight run
  function runStrip(a, b, y, w = 0.05) { const dx = b[0] - a[0], dz = b[1] - a[1]; box(Math.hypot(dx, dz), w, w, P.glow, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, { ry: Math.atan2(-dz, dx), ...nc }); }
  // hazard-striped transformer plate with the transformer on it
  function transformerYard(x, z, ry = 0) {
    box(1.2, 0.03, 1.0, P.dark, x, 0, z, { ...nc, ry });
    const c = Math.cos(ry), s = -Math.sin(ry);
    for (const [w, d, ox, oz] of [[1.2, 0.08, 0, -0.5], [1.2, 0.08, 0, 0.5], [0.08, 1.0, -0.6, 0], [0.08, 1.0, 0.6, 0]]) box(w, 0.04, d, M.hazard, x + c * ox - s * oz, 0, z + s * ox + c * oz, { ...nc, ry });
    P.transformer(x, z, ry); ao(x, z, 1.0, 0.8, 0.35);
  }
  // a warbot (the "Lancer" in miniature: tracks under skirts, wedge hull, low turret with twin rails), facing +z
  const wbArmor = M.paint('#3a4046'), wbTop = M.paint('#4f565e', { rivets: false });
  function warbot(x, z, ry = 0, s = 1, o = {}) {
    const g = group(x, o.y || 0, z, ry), p = { parent: g };
    for (const sx of [-1, 1]) {
      box(0.24 * s, 0.24 * s, 1.3 * s, M.dark, sx * 0.36 * s, 0, 0, { ...p, dirt: 0.6 });
      box(0.09 * s, 0.2 * s, 1.24 * s, wbArmor, sx * 0.5 * s, 0.1 * s, -0.02 * s, { ...p, dirt: 0.3 });
      box(0.02 * s, 0.03 * s, 1.0 * s, P.glow, sx * 0.55 * s, 0.2 * s, 0, { ...p, ...nc });
    }
    box(0.86 * s, 0.24 * s, 1.08 * s, wbArmor, 0, 0.16 * s, -0.08 * s, { ...p, dirt: 0.2 });
    const nose = box(0.86 * s, 0.24 * s, 0.34 * s, wbArmor, 0, 0.16 * s, 0.5 * s, { ...p, dirt: 0.2 }); nose.rotation.x = 0.5;
    box(0.5 * s, 0.03 * s, 0.05 * s, P.glow, 0, 0.36 * s, 0.5 * s, { ...p, ...nc });
    box(0.5 * s, 0.17 * s, 0.5 * s, wbTop, 0, 0.4 * s, -0.22 * s, { ...p, dirt: 0 });
    for (const sx of [-0.07, 0.07]) box(0.05 * s, 0.05 * s, 0.85 * s, M.steel, sx * s, 0.47 * s, 0.32 * s, { ...p, dirt: 0 });
    box(0.03 * s, 0.32 * s, 0.03 * s, M.steel, 0.16 * s, 0.57 * s, -0.36 * s, { ...p, dirt: 0 });
    if (o.ao !== false) ao(x, z, 0.95 * s, 1.35 * s, 0.4);
    return g;
  }
  // a rack bay: a gunmetal frame over a parked warbot, a charging arm and cable to its back, a team lamp on the beam
  function rack(x, z, h = 1.25, ry = 0) {
    const g = group(x, 0, z, ry), p = { parent: g };
    for (const sx of [-0.62, 0.62]) { box(0.1, h, 0.1, gun, sx, 0, -0.62, { ...p, dirt: 0.4 }); box(0.06, 0.06, 0.62, gun, sx, 0.12, -0.31, { ...p, dirt: 0.4 }); }
    box(1.34, 0.12, 0.14, gun, 0, h, -0.62, { ...p, dirt: 0 });
    box(0.5, 0.36, 0.2, P.steel, 0, h - 0.5, -0.66, { ...p, dirt: 0.2 });                        // charger box
    box(0.08, 0.08, 0.03, P.green, -0.12, h - 0.26, -0.55, { ...p, ...nc }); box(0.08, 0.08, 0.03, P.amber, 0.04, h - 0.26, -0.55, { ...p, ...nc });
    box(0.3, 0.05, 0.03, P.glowSoft, 0, h - 0.4, -0.55, { ...p, ...nc });
    box(1.1, 0.05, 0.05, P.glow, 0, h - 0.06, -0.54, { ...p, ...nc });                            // team lamp strip on the beam
    box(0.08, 0.08, 0.45, P.steelD, 0, h - 0.18, -0.35, { ...p, dirt: 0 });                       // charging arm
    const c0 = new THREE.Vector3(0, h - 0.2, -0.12), c1 = new THREE.Vector3(0, 0.55, -0.42);
    const pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([0, c0.y + (c1.y - c0.y) * t - 0.12 * Math.sin(Math.PI * t), c0.z + (c1.z - c0.z) * t]); }
    L.pipe(pts.map(q => { const w = new THREE.Vector3(...q).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry); return [w.x + x, w.y, w.z + z]; }), 0.025, P.dark);
    box(0.06 * 1.2, 0.06, 0.06, P.glow, 0, 0.52, -0.42, { ...p, ...nc });
    return g;
  }

  if (v === 'a') prefabHall(); else if (v === 'b') hangar(); else rackYard();

  // ================================================================ A: Prefab Hall
  function prefabHall() {
    const H = 1.85, D = 1.8;                          // one container module: 2.9 long, 1.8 deep, 1.85 high
    const z0 = -3.35;                                   // back edge of the hall; two rows of modules front and back
    const zs = [z0 + D / 2, z0 + D * 1.5];              // row centres (back, front)
    const xs = [-0.05, 2.85];                           // module centres in each row (2 per row, 2.9 long)
    const BX0 = -4.25, BX1 = -1.5, BZ0 = z0 - 0.1, BZ1 = z0 + 2 * D + 0.55, BH = 2.8;   // the vehicle-bay module
    ao(1.4, z0 + D, 5.9, 3.2, 0.5); ao((BX0 + BX1) / 2, (BZ0 + BZ1) / 2, 2.8, 3.6, 0.5);
    dust(1.4, z0 + D, 5.8, 2 * D, 0.55); dust((BX0 + BX1) / 2, (BZ0 + BZ1) / 2, BX1 - BX0, BZ1 - BZ0, 0.6);
    // container modules: corrugated walls, gunmetal corner posts and castings, roof with an inset team panel
    for (const [r, zc] of zs.entries()) for (const [i, xc] of xs.entries()) {
      const L0 = 2.88, mat = (r + i) % 2 ? corr : corrD;
      box(L0, H, D - 0.02, mat, xc, 0.08, zc, { dirt: 0.7, dirtH: 0.6 });
      box(L0 + 0.04, 0.08, D + 0.02, gun, xc, 0, zc, { dirt: 0.4 });                              // sill
      box(L0 + 0.04, 0.09, D + 0.02, gun, xc, H + 0.08, zc, { dirt: 0 });                           // top rail
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.12, H + 0.17, 0.12, gun, xc + sx * (L0 / 2 - 0.04), 0, zc + sz * (D / 2 - 0.04), { dirt: 0.3 });
      box(L0 * 0.36, 0.03, D - 0.4, teamRoof, xc + (i ? 0.62 : -0.62), H + 0.17, zc, { dirt: 0, cast: false });   // team roof panel
      box(0.05, 0.035, D - 0.4, gun, xc + (i ? 0.62 : -0.62), H + 0.17, zc, { dirt: 0, cast: false });
    }
    // joints between modules: dark rubber seals
    box(0.08, H + 0.1, 2 * D, M.dark, 1.4, 0.08, z0 + D, { dirt: 0 });
    box(5.8, 0.1, 0.06, M.dark, 1.4, H + 0.08, z0 + D, { dirt: 0 });
    // front row: rows of small lit windows and a personnel door with steps
    const zf = z0 + 2 * D + 0.01;
    P.windows(2.1, 0.26, xs[0], 1.05, zf, 0, 5);
    P.windows(1.35, 0.26, xs[1] - 0.65, 1.05, zf, 0, 3);
    P.windows(1.6, 0.18, xs[0], 0.55, zf, 0, 6);
    { const dx = xs[1] + 0.75;
      box(0.62, 1.15, 0.06, gun, dx, 0.12, zf + 0.01, { dirt: 0.3 }); box(0.5, 1.05, 0.05, M.dark, dx, 0.14, zf + 0.03, { dirt: 0 });
      box(0.16, 0.24, 0.03, P.warm, dx + 0.12, 0.85, zf + 0.06, nc);
      box(0.7, 0.05, 0.05, P.glow, dx, 1.36, zf + 0.04, nc);
      box(0.9, 0.12, 0.3, gun, dx, 0, zf + 0.16, { dirt: 0.4 }); box(0.9, 0.06, 0.3, gun, dx, 0, zf + 0.44, { dirt: 0.4 });
      box(0.95, 0.05, 0.62, M.hazard, dx, 0.12, zf + 0.33, { dirt: 0, cast: false });
      P.windows(0.5, 0.26, xs[1] + 1.27, 1.05, zf, 0, 1); }
    // back-row windows seen over the roof edge? no: a strip of clerestory lights on the back row's front lip instead
    // team strip along the roof's front edge, with a hazard band on the edge itself
    box(5.8, 0.06, 0.12, M.hazard, 1.4, H + 0.17, zf - 0.08, { dirt: 0, cast: false });
    runStrip([-1.5, zf + 0.03], [4.3, zf + 0.03], H + 0.02);
    // roof vents: mushroom vents and an air-handling box on each module
    for (const [x, z] of [[-0.9, zs[0] - 0.1], [0.85, zs[1] - 0.15], [2.1, zs[0] + 0.05], [3.75, zs[1] - 0.1]]) {
      cyl(0.13, 0.28, M.steel, x, H + 0.17, z, { dirt: 0 }); cyl(0.26, 0.09, armor, x, H + 0.45, z, { rTop: 0.15, dirt: 0 });
    }
    for (const [x, z] of [[0.2, zs[0] - 0.1], [3.2, zs[0] - 0.05]]) {
      box(0.85, 0.42, 0.62, plate, x, H + 0.17, z, { dirt: 0.2 }); box(0.6, 0.04, 0.4, M.grille(), x, H + 0.6, z, { dirt: 0 });
      cyl(0.2, 0.02, M.dark, x, H + 0.6, z, { dirt: 0 });
    }
    // cable tray: a ladder tray on short posts along the roof between the rows, feeding down to the transformer
    const ty = H + 0.55, tz = z0 + D - 0.02;
    for (let x = -1.3; x <= 4.1; x += 0.9) box(0.05, ty - H - 0.17, 0.05, gun, x, H + 0.17, tz, { dirt: 0 });
    box(5.5, 0.05, 0.36, M.grating, 1.4, ty, tz, { dirt: 0 });
    for (const s of [-1, 1]) box(5.5, 0.12, 0.03, P.steel, 1.4, ty, tz + s * 0.18, { dirt: 0 });
    for (const [dz, r] of [[-0.08, 0.035], [0.02, 0.03], [0.1, 0.04]]) pipe([[-1.4, ty + 0.08, tz + dz], [4.1, ty + 0.08, tz + dz]], r, P.dark);
    P.conduit([[4.12, ty + 0.08, tz], [4.48, ty + 0.08, tz], [4.48, 0.4, tz], [4.48, 0.4, zf + 0.75], [4.2, 0.4, zf + 0.75]], 0.055);
    transformerYard(3.75, zf + 0.85, 0);
    P.cable([-1.4, ty + 0.1, tz], [BX1 + 0.05, BH - 0.3, tz], 0.12);

    // the vehicle-bay module: taller, with a big roll-up door on its front face
    box(BX1 - BX0, BH, BZ1 - BZ0, corr, (BX0 + BX1) / 2, 0.08, (BZ0 + BZ1) / 2, { dirt: 0.8, dirtH: 0.7 });
    box(BX1 - BX0 + 0.06, 0.1, BZ1 - BZ0 + 0.06, gun, (BX0 + BX1) / 2, 0, (BZ0 + BZ1) / 2, { dirt: 0.4 });
    box(BX1 - BX0 + 0.1, 0.12, BZ1 - BZ0 + 0.1, gun, (BX0 + BX1) / 2, BH + 0.08, (BZ0 + BZ1) / 2, { dirt: 0 });
    for (const sx of [BX0 + 0.05, BX1 - 0.05]) for (const sz of [BZ0 + 0.05, BZ1 - 0.05]) box(0.14, BH + 0.2, 0.14, gun, sx, 0, sz, { dirt: 0.3 });
    // roof: two team panels with a walkway between, a hazard band round the roof edge
    for (const s of [1]) box(0.95, 0.03, BZ1 - BZ0 - 0.6, teamRoof, (BX0 + BX1) / 2 + s * 0.62, BH + 0.2, (BZ0 + BZ1) / 2, { dirt: 0, cast: false });
    box(BX1 - BX0 + 0.1, 0.035, 0.1, M.hazard, (BX0 + BX1) / 2, BH + 0.2, BZ1 - 0.0, { dirt: 0, cast: false });
    box(0.1, 0.035, BZ1 - BZ0, M.hazard, BX0 - 0.0, BH + 0.2, (BZ0 + BZ1) / 2, { dirt: 0, cast: false });
    // the roll-up door: hazard-striped jambs, a steel hood, horizontal slats, raised a hand's width
    const DX = (BX0 + BX1) / 2, DW = 2.05, DH = 2.15, fz = BZ1 + 0.01; const slatA = M.paint('#7b8085', { rivets: false }), slatB = M.paint('#6c7176', { rivets: false });
    box(DW + 0.1, DH + 0.1, 0.05, M.dark, DX, 0.08, fz, { dirt: 0 });
    for (let k = 0; k < 12; k++) box(DW - 0.04, 0.15, 0.06, k % 2 ? slatA : slatB, DX, 0.36 + k * 0.155, fz + 0.03, { dirt: 0.25, dirtH: 1.5 });
    box(DW, 0.12, 0.08, gun, DX, 0.3, fz + 0.04, { dirt: 0.3 });
    for (const s of [-1, 1]) box(0.16, DH + 0.2, 0.12, M.hazard, DX + s * (DW / 2 + 0.08), 0.08, fz + 0.04, { dirt: 0.2 });
    box(DW + 0.5, 0.28, 0.3, plate, DX, DH + 0.2, fz + 0.12, { dirt: 0 });          // door hood
    box(DW + 0.3, 0.05, 0.05, P.glow, DX, DH + 0.14, fz + 0.2, nc);                   // team strip under the hood
    for (const s of [-1, 1]) { box(0.14, 0.1, 0.12, P.steelD, DX + s * (DW / 2 + 0.25), DH + 0.52, fz + 0.06, { dirt: 0 }); box(0.12, 0.06, 0.04, P.warm, DX + s * (DW / 2 + 0.25), DH + 0.5, fz + 0.13, nc); }
    // a slit of light under the door, the apron and its hazard plate
    box(DW - 0.1, 0.05, 0.03, P.warm, DX, 0.3, fz + 0.09, nc);
    box(DW + 0.6, 0.04, 1.5, M.concrete, DX, 0, fz + 0.8, { dirt: 0.5, cast: false });
    box(DW + 0.6, 0.045, 0.22, M.hazard, DX, 0, fz + 1.44, { dirt: 0, cast: false });
    for (const s of [-1, 1]) box(0.06, 0.045, 1.2, M.hazard, DX + s * (DW / 2 + 0.25), 0, fz + 0.7, { dirt: 0, cast: false });
    // windows on the bay's front corner, a team light strip round its top
    P.windows(0.5, 0.22, BX1 - 0.32, 1.95, fz, 0, 1);
    runStrip([BX0, BZ1 + 0.04], [BX1, BZ1 + 0.04], BH + 0.02);
    runStrip([BX1 + 0.04, BZ0], [BX1 + 0.04, BZ1], BH + 0.02);
    // mast with the beacon and a whip antenna on the bay roof; floodlights on the roof corners aimed at the apron
    const mx = BX0 + 0.35, mz = BZ0 + 0.4;
    box(0.4, 0.3, 0.4, P.steel, mx, BH + 0.2, mz, { dirt: 0.2 });
    cyl(0.05, 1.5, P.steelD, mx, BH + 0.5, mz, { seg: 10, dirt: 0 });
    for (const y of [BH + 1.0, BH + 1.5]) box(0.36, 0.04, 0.04, P.steelD, mx, y, mz, { dirt: 0 });
    P.beacon(mx, BH + 2.08, mz); mark('beacon', mx, BH + 2.08, mz);
    cyl(0.015, 1.1, M.steel, mx + 0.5, BH + 0.2, mz + 0.2, { seg: 6, dirt: 0 });
    flood(BX0 + 0.3, BZ1 - 0.3, 0.45, 0.25, 2.6, BH + 0.2);
    flood(BX1 - 0.3, BZ1 - 0.3, 0.45, -0.1, 2.6, BH + 0.2);
    // pole floods at the front right, lighting the yard and the door of the hall
    flood(4.2, 4.15, 2.2, -2.6, 2.0);
    flood(-4.2, 4.15, 2.2, 2.6, 2.0);
    // a warbot rolling out of the bay onto the apron, a second one parked by the hall
    warbot(DX, fz + 1.05, 0, 1.0);
    for (const x of [0.55, 1.85, 3.15]) { warbot(x, 2.55, 0, 0.95); box(0.05, 0.04, 1.5, M.paint('#d8d2bf', { rivets: false }), x + 0.65, 0, 2.55, { dirt: 0, cast: false }); }
    box(0.05, 0.04, 1.5, M.paint('#d8d2bf', { rivets: false }), -0.1, 0, 2.55, { dirt: 0, cast: false });
    box(4.0, 0.04, 0.05, M.paint('#d8d2bf', { rivets: false }), 1.55, 0, 3.3, { dirt: 0, cast: false });
    // junction box and conduit into the bay; a fuel drum pair and a crate by the hall
    P.junction(-1.05, zf + 0.5, 0);
    P.conduit([[-1.05, 0.4, zf + 0.28], [-1.05, 0.4, zf + 0.12], [BX1 + 0.02, 0.4, zf + 0.12]], 0.05);
    for (const [x, z] of [[-0.55, 1.5], [-0.15, 1.62]]) { cyl(0.2, 0.55, M.paint('#5d6247', { rivets: false }), x, 0, z, { seg: 20, dirt: 0.5 }); cyl(0.205, 0.04, gun, x, 0.38, z, { seg: 20, dirt: 0 }); }
    box(0.7, 0.42, 0.5, M.paint('#5d6247'), -0.1, 0, zf + 0.45, { ry: 0.08 }); box(0.72, 0.06, 0.52, M.hazard, -0.1, 0.28, zf + 0.45, { ry: 0.08, dirt: 0 });
    dust(DX, fz + 1.05, 1.2, 1.6, 0.35, 0.6);
  }

  // ================================================================ B: Hangar
  function hangar() {
    const RX = 3.05, RY = 2.75, Z0 = -3.8, Z1 = 2.1, cx = -0.1;    // a half-ellipse arch along z, front end at Z1
    ao(cx, (Z0 + Z1) / 2, 6.4, 6.6, 0.55); dust(cx, (Z0 + Z1) / 2, 2 * RX, Z1 - Z0, 0.6, 0.85);
    // the corrugated shell: ribs run round the arch
    function shell(rx, ry, za, zb, mat, o = {}) {
      const NA = 48, pos = [], uv = [], idx = [], arcs = [0];
      for (let i = 1; i <= NA; i++) { const a0 = Math.PI * (i - 1) / NA, a1 = Math.PI * i / NA; arcs.push(arcs[i - 1] + Math.hypot(rx * (Math.cos(a1) - Math.cos(a0)), ry * (Math.sin(a1) - Math.sin(a0)))); }
      for (let i = 0; i <= NA; i++) { const a = Math.PI * i / NA;
        for (const z of [za, zb]) { pos.push(cx + rx * Math.cos(a), (o.y0 || 0) + ry * Math.sin(a), z); uv.push(z / 2 * (o.rib || 1), arcs[i] / 2); } }
      for (let i = 0; i < NA; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      return mesh(geo, mat, 0, 0, 0, { dirt: o.dirt ?? 0.75, dirtH: 0.8 });
    }
    const shellM = M.ribbed('#575e64').clone(); shellM.side = THREE.DoubleSide;
    shell(RX, RY, Z0, Z1, shellM, { y0: 0.12 });
    // concrete footing curbs along both sides and a steel rib every 1.25 units round the arch
    for (const s of [-1, 1]) box(0.36, 0.2, Z1 - Z0 + 0.1, M.concrete, cx + s * RX, 0, (Z0 + Z1) / 2, { dirt: 0.6 });
    for (let z = Z0 + 0.05; z <= Z1 + 0.01; z += (Z1 - Z0 - 0.1) / 5) {
      const pts = []; for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push([cx + (RX + 0.05) * Math.cos(a), 0.12 + (RY + 0.05) * Math.sin(a), z]); }
      L.pipe(pts, 0.05, gun);
    }
    // team roof panels: a run of team-painted sheets along the crown, and translucent skylights either side
    { const a0 = Math.PI * 0.42, a1 = Math.PI * 0.58, NA = 10, pos = [], uv = [], idx = [];
      for (let i = 0; i <= NA; i++) { const a = a0 + (a1 - a0) * i / NA; for (const z of [Z0 + 0.4, Z1 - 0.4]) { pos.push(cx + (RX + 0.035) * Math.cos(a), 0.12 + (RY + 0.035) * Math.sin(a), z); uv.push(z / 2, i / NA); } }
      for (let i = 0; i < NA; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const tm = teamRoof.clone(); tm.side = THREE.DoubleSide; mesh(geo, tm, 0, 0, 0, { dirt: 0, cast: false }); }
    // hazard band round the front arch's edge
    { const pts = []; for (let i = 0; i <= 40; i++) { const a = Math.PI * i / 40; pts.push([cx + (RX + 0.02) * Math.cos(a), 0.12 + (RY + 0.02) * Math.sin(a)]); }
      for (let i = 0; i < 40; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; const len = Math.hypot(x1 - x0, y1 - y0);
        const m = box(len + 0.01, 0.16, 0.14, M.hazard, (x0 + x1) / 2, 0, Z1 + 0.03, { dirt: 0, cast: false }); m.geometry.translate(0, -0.08, 0); m.position.y = (y0 + y1) / 2; m.rotation.z = Math.atan2(y1 - y0, x1 - x0); } }
    // the front end wall: armour plate with a wide door opening, the roll-up door half up
    const DW = 3.3, DH = 2.3;
    const sh = new THREE.Shape(); sh.moveTo(cx + RX, 0);
    for (let i = 0; i <= 48; i++) { const a = Math.PI * i / 48; sh.lineTo(cx + RX * Math.cos(a), 0.12 + RY * Math.sin(a)); }
    sh.lineTo(cx - RX, 0); sh.lineTo(cx - DW / 2, 0); sh.lineTo(cx - DW / 2, DH); sh.lineTo(cx + DW / 2, DH); sh.lineTo(cx + DW / 2, 0); sh.closePath();
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 4 });
    { const u = wg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 2, u.getY(i) / 2); }
    mesh(wg, plate, 0, 0, Z1 - 0.06, { dirt: 0.6, dirtH: 0.7 });
    // back wall (closed)
    { const s2 = new THREE.Shape(); s2.moveTo(cx + RX, 0); for (let i = 0; i <= 48; i++) { const a = Math.PI * i / 48; s2.lineTo(cx + RX * Math.cos(a), 0.12 + RY * Math.sin(a)); } s2.lineTo(cx - RX, 0); s2.closePath();
      const g2 = new THREE.ExtrudeGeometry(s2, { depth: 0.1, bevelEnabled: false, curveSegments: 4 }); mesh(g2, plate, 0, 0, Z0 - 0.04, { dirt: 0.5 }); }
    // door frame: hazard-striped jambs and a steel header; the door rolled up to 60 %
    for (const s of [-1, 1]) box(0.18, DH + 0.05, 0.16, M.hazard, cx + s * (DW / 2 + 0.09), 0, Z1 + 0.04, { dirt: 0.2 });
    box(DW + 0.6, 0.3, 0.32, gun, cx, DH, Z1 + 0.1, { dirt: 0 });
    box(DW + 0.4, 0.05, 0.05, P.glow, cx, DH - 0.06, Z1 + 0.27, nc);
    hcyl(0.16, DW, plate, cx, DH - 0.12, Z1 - 0.2, { axis: 'x', dirt: 0 });                // the door rolled up into its drum
    box(DW - 0.04, 0.1, 0.07, gun, cx, DH - 0.34, Z1 - 0.06, { dirt: 0 });
    // inside: a dark floor, a warm work light, and the charging rack with warbots docked facing out
    box(2 * RX - 0.2, 0.02, Z1 - Z0 - 0.2, M.plain('#3a3936', 0.9), cx, 0, (Z0 + Z1) / 2, { dirt: 0, cast: false });
    pointLight('#ffd9a0', 6 * (L.TOD === 'day' ? 1 : 1.4), cx, 1.4, Z1 - 0.3, 4.2);
    for (const x of [-1.0, 0.0, 1.0]) {
      const g = group(cx + x, 0, Z1 - 0.5, 0), p = { parent: g };
      for (const sx of [-0.46, 0.46]) box(0.08, 0.95, 0.08, gun, sx, 0, -0.45, p);
      box(1.0, 0.1, 0.12, gun, 0, 0.95, -0.45, p);
      box(0.84, 0.05, 0.05, P.glow, 0, 0.86, -0.38, { ...p, ...nc });
      box(0.36, 0.3, 0.18, P.steel, 0, 0.5, -0.5, p);
      box(0.07, 0.07, 0.03, P.green, -0.08, 0.68, -0.4, { ...p, ...nc }); box(0.07, 0.07, 0.03, P.amber, 0.06, 0.68, -0.4, { ...p, ...nc });
      box(0.06, 0.06, 0.3, P.glow, 0, 0.42, -0.25, { ...p, ...nc });
      warbot(cx + x, Z1 - 0.5, 0, 0.66, { ao: false });
    }
    // the floor markings and apron in front of the door; a warbot rolling out
    box(DW + 0.8, 0.04, 2.0, M.concrete, cx, 0, Z1 + 1.1, { dirt: 0.4, cast: false });
    box(DW + 0.8, 0.045, 0.2, M.hazard, cx, 0, Z1 + 2.0, { dirt: 0, cast: false });
    for (const s of [-1, 1]) box(0.06, 0.045, 1.7, M.hazard, cx + s * (DW / 2 + 0.3), 0, Z1 + 1.05, { dirt: 0, cast: false });
    warbot(cx + 0.75, Z1 + 1.0, 0.12, 1.0);
    dust(cx + 0.75, Z1 + 1.0, 1.0, 1.4, 0.3, 0.5);
    // small lit windows low on both flanks of the arch
    for (const s of [-1, 1]) for (const z of [-2.7, -1.3, 0.1, 1.4]) {
      const a = s < 0 ? Math.PI * 0.86 : Math.PI * 0.14, px = cx + (RX + 0.03) * Math.cos(a), py = 0.12 + (RY + 0.03) * Math.sin(a);
      const g = group(px, py, z, 0); g.rotation.z = a - Math.PI / 2;
      box(0.06, 0.24, 0.5, P.dark, 0, -0.12, 0, { parent: g, ...nc }); box(0.08, 0.17, 0.42, P.warm, 0, -0.085, 0, { parent: g, ...nc });
    }
    // team strips along both footings; turbine vents on the crown; mast and beacon at the back of the crown
    for (const s of [-1, 1]) box(0.05, 0.05, Z1 - Z0, P.glow, cx + s * (RX + 0.2), 0.2, (Z0 + Z1) / 2, nc);
    for (const z of [-2.4, -0.4]) { const y = 0.12 + RY; cyl(0.12, 0.25, M.steel, cx + 0.62, y - 0.1, z, { dirt: 0 }); sphere(0.22, M.ribbed('#8a9096'), cx + 0.62, y + 0.15, z, { dirt: 0 }); }
    { const mx = cx - 0.55, mz = Z0 + 0.45, y = 0.12 + RY * Math.sin(Math.acos(-0.55 / RX)) - 0.02;
      box(0.36, 0.2, 0.36, P.steel, mx, y, mz, { dirt: 0 }); cyl(0.05, 1.3, P.steelD, mx, y + 0.2, mz, { seg: 10, dirt: 0 });
      box(0.34, 0.04, 0.04, P.steelD, mx, y + 1.0, mz, { dirt: 0 });
      P.beacon(mx, y + 1.58, mz); mark('beacon', mx, y + 1.58, mz); }
    // floodlights: a pair on the door header aimed down at the apron, pole floods at the front corners
    for (const s of [-1, 1]) {
      const x = cx + s * 1.0, g = group(x, DH + 0.3, Z1 + 0.2, 0), t = new THREE.Group(); t.rotation.x = 0.8; g.add(t);
      box(0.38, 0.22, 0.16, P.steel, 0, -0.11, 0.03, { parent: t, dirt: 0 }); box(0.32, 0.17, 0.03, P.white, 0, -0.085, 0.12, { parent: t, ...nc });
      pointLight('#fff1d6', 3 * NB, x, 0.9, Z1 + 1.5, 4.2);
    }
    flood(-4.1, 4.15, 2.3, 2.6, 2.0); flood(4.15, 4.1, 2.3, -2.55, 2.0);
    // annexe on the right flank: a generator box with a transformer and a conduit into the shell
    transformerYard(3.95, -1.3, Math.PI / 2);
    P.conduit([[3.95, 0.4, -0.75], [3.95, 0.4, -0.35], [cx + RX + 0.12, 0.4, -0.35]], 0.055);
    box(0.9, 0.95, 1.4, plate, 3.95, 0, -3.1, { dirt: 0.6 }); box(0.92, 0.05, 1.42, M.hazard, 3.95, 0.95, -3.1, { dirt: 0 });
    box(0.03, 0.5, 0.9, M.grille(), 3.49, 0.25, -3.1, { dirt: 0 });
    P.conduit([[3.5, 0.6, -2.5], [cx + RX + 0.12, 0.6, -2.5]], 0.05);
    P.junction(-3.95, 1.55, Math.PI / 2);
    P.conduit([[-3.74, 0.4, 1.55], [cx - RX - 0.14, 0.4, 1.55]], 0.05);
    // crates and drums by the left flank
    box(0.75, 0.45, 0.55, M.paint('#5d6247'), -3.95, 0, -0.4, { ry: 0.1 }); box(0.77, 0.06, 0.57, M.hazard, -3.95, 0.3, -0.4, { ry: 0.1, dirt: 0 });
    for (const [x, z] of [[-4.0, -1.35], [-3.95, -1.8]]) { cyl(0.2, 0.55, M.paint('#5d6247', { rivets: false }), x, 0, z, { seg: 20, dirt: 0.5 }); cyl(0.205, 0.04, gun, x, 0.38, z, { seg: 20, dirt: 0 }); }
  }

  // ================================================================ C: Rack Yard
  // Refined for 45 px: one solid mid-grey roof slab (a single clean rectangle), one bold team stripe along its front
  // edge, the front row of racks poking out under that edge with lit charging lamps, and a tall two-storey command
  // cabin with a high beacon mast at the left end, so the outline is asymmetric.
  function rackYard() {
    const SX0 = -1.75, SX1 = 4.35, SZ0 = -4.0, SZ1 = 1.05, RH0 = 2.6, RH1 = 2.3;     // the shelter (roof slopes to the back)
    const rh = z => RH1 + (RH0 - RH1) * (z - SZ0) / (SZ1 - SZ0);
    const scx = (SX0 + SX1) / 2, scz = (SZ0 + SZ1) / 2;
    ao(scx, scz, 6.2, 5.2, 0.3);
    box(SX1 - SX0, 0.035, SZ1 - SZ0, M.rough('#7d776d'), scx, 0, scz, { dirt: 0.2, cast: false });
    // columns (gunmetal I-sections) and the roof beams
    const cols = [SX0 + 0.1, scx - 1.0, scx + 1.0, SX1 - 0.1];
    for (const x of cols) for (const z of [SZ0 + 0.1, -0.35, SZ1 - 0.1]) {
      box(0.16, rh(z), 0.16, gun, x, 0, z, { dirt: 0.5 }); box(0.3, 0.06, 0.3, gun, x, 0.03, z, { dirt: 0.4 });
    }
    for (const x of cols) beam([x, rh(SZ0) - 0.1, SZ0 + 0.02], [x, rh(SZ1) - 0.1, SZ1 - 0.02], 0.14, 0.2, gun);
    // the roof: one solid mid-grey slab with a gunmetal edge, tilted to the back
    const tilt = Math.atan2(RH0 - RH1, SZ1 - SZ0), len = Math.hypot(SZ1 - SZ0, RH0 - RH1) + 0.5, rw = SX1 - SX0 + 0.3;
    const slab = M.paint('#6e747a', { rivets: false, panelW: 512, panelH: 256 });
    const roofAt = (w, h, d, mat, dy, dz = 0, o = {}) => { const m = box(w, h, d, mat, scx, 0, scz + dz, { dirt: 0, ...o }); m.geometry.translate(0, -h / 2, 0); m.position.y = (RH0 + RH1) / 2 + dy; m.rotation.x = -tilt; return m; };
    roofAt(rw, 0.12, len, slab, 0.06);
    for (const s of [-1, 1]) { const m = box(0.08, 0.2, len, gun, scx + s * rw / 2, 0, scz, { dirt: 0 }); m.geometry.translate(0, -0.1, 0); m.position.y = (RH0 + RH1) / 2 + 0.04; m.rotation.x = -tilt; }
    // a few roof details kept low and grey so the slab stays one rectangle: two flat vents and the cable entry
    for (const x of [scx - 1.6, scx + 1.6]) { const z = -2.9; box(0.6, 0.08, 0.45, slab, x, rh(z) + 0.1, z, { dirt: 0 }); }
    // the team band: a team-painted roof panel along the whole front edge of the slab
    { const dz = (len / 2 - 0.55) * Math.cos(tilt); roofAt(rw - 0.2, 0.03, 0.8, teamRoof, rh(scz + dz) - (RH0 + RH1) / 2 + 0.135, dz, { cast: false }); }
    // the bold team stripe: a team fascia along the whole front edge, a light strip under it, hazard ends
    const fz = SZ1 + 0.25, fy = rh(SZ1) + 0.06;
    box(rw + 0.04, 0.32, 0.1, teamRoof, scx, fy - 0.26, fz, { dirt: 0 });
    box(rw + 0.08, 0.06, 0.14, gun, scx, fy + 0.04, fz - 0.02, { dirt: 0 });
    box(rw - 0.1, 0.07, 0.07, P.glowHi, scx, fy - 0.36, fz + 0.03, nc);
    for (const s of [-1, 1]) box(0.3, 0.34, 0.12, M.hazard, scx + s * (rw / 2 - 0.1), fy - 0.27, fz + 0.01, { dirt: 0 });
    // two rows of rack bays (three a row), warbots docked facing out; the front row pokes out under the roof edge
    const bx = [-0.6, 1.3, 3.2];
    for (const [r, z] of [[0, -1.75], [1, 1.0]]) for (const x of bx) {
      rack(x, z, 1.3, 0); warbot(x, z + 0.05, 0, 0.9);
      box(1.5, 0.04, 0.05, M.hazard, x, 0.035, z + 0.75, { dirt: 0, cast: false });
      for (const s of [-1, 1]) box(0.05, 0.04, 1.6, M.hazard, x + s * 0.75, 0.035, z, { dirt: 0, cast: false });
      // the charging lamps: a lit pad strip on the floor at the bay mouth and a lamp post either side
      box(1.1, 0.025, 0.12, P.glow, x, 0.04, z + 0.86, nc);
      for (const s of [-1, 1]) { box(0.1, 0.55, 0.1, gun, x + s * 0.68, 0, z + 0.62, { dirt: 0.3 }); box(0.12, 0.16, 0.12, P.glowHi, x + s * 0.68, 0.55, z + 0.62, nc); }
      if (r) pointLight(P.glow.color, 1.6 * NB, x, 0.7, z + 1.1, 2.2);
    }
    // lamps under the roof between the rows
    for (const x of bx) { box(0.5, 0.06, 0.14, P.steelD, x, rh(-0.35) - 0.3, -0.35, { dirt: 0 }); box(0.42, 0.03, 0.1, P.white, x, rh(-0.35) - 0.33, -0.35, nc);
      pointLight('#fff1d6', 2.0 * NB, x, 1.4, -0.2, 3.2); }
    // cable trays overhead along each rack row, fed from the cabin
    for (const z of [-2.35, 0.4]) { box(SX1 - SX0 - 0.3, 0.05, 0.25, M.grating, scx + 0.1, rh(z) - 0.5, z, { dirt: 0 });
      pipe([[SX0 + 0.1, rh(z) - 0.43, z], [SX1 - 0.2, rh(z) - 0.43, z]], 0.04, P.dark); }

    // the command cabin at the left end: two storeys, a glazed control room on top, a tall mast with the beacon
    const CX0 = -4.3, CX1 = -1.95, CZ0 = -4.0, CZ1 = -0.45, CH = 1.9;
    const ccx = (CX0 + CX1) / 2, ccz = (CZ0 + CZ1) / 2;
    ao(ccx, ccz, 2.4, 3.6, 0.55); dust(ccx, ccz, CX1 - CX0, CZ1 - CZ0, 0.6, 0.7);
    box(CX1 - CX0, CH, CZ1 - CZ0, corr, ccx, 0.12, ccz, { dirt: 0.8, dirtH: 0.6 });
    box(CX1 - CX0 + 0.1, 0.12, CZ1 - CZ0 + 0.1, gun, ccx, 0, ccz, { dirt: 0.5 });
    box(CX1 - CX0 + 0.14, 0.12, CZ1 - CZ0 + 0.14, gun, ccx, CH + 0.12, ccz, { dirt: 0 });
    for (const sx of [CX0 + 0.04, CX1 - 0.04]) for (const sz of [CZ0 + 0.04, CZ1 - 0.04]) box(0.12, CH + 0.24, 0.12, gun, sx, 0, sz, { dirt: 0.3 });
    box(CX1 - CX0 + 0.14, 0.035, 0.1, M.hazard, ccx, CH + 0.24, CZ1 + 0.02, { dirt: 0, cast: false });
    P.windows(1.7, 0.3, ccx, 1.2, CZ1 + 0.01, 0, 4);
    P.windows(1.5, 0.26, CX1 + 0.01, 1.2, ccz - 0.5, Math.PI / 2, 3);
    { const dx = CX1 - 0.02, dz = CZ1 - 0.45;
      box(0.05, 1.1, 0.5, M.dark, dx + 0.03, 0.14, dz, { dirt: 0 }); box(0.04, 0.05, 0.6, P.glow, dx + 0.06, 1.32, dz, nc);
      box(0.5, 0.05, 0.6, M.grating, dx + 0.3, 0.12, dz, { dirt: 0 }); box(0.5, 0.12, 0.6, gun, dx + 0.3, 0, dz, { dirt: 0.4 }); }
    // the control room: set back on the roof, windows all round, a team roof panel, a walkway rail at the front
    const UX0 = CX0 + 0.2, UX1 = CX1 - 0.25, UZ0 = CZ0 + 0.35, UZ1 = CZ1 - 0.6, UY = CH + 0.24, UH = 1.15;
    const ucx = (UX0 + UX1) / 2, ucz = (UZ0 + UZ1) / 2;
    box(UX1 - UX0, UH, UZ1 - UZ0, armor, ucx, UY, ucz, { dirt: 0.3 });
    P.windows(UX1 - UX0 - 0.3, 0.42, ucx, UY + 0.5, UZ1 + 0.01, 0, 4);
    P.windows(UZ1 - UZ0 - 0.4, 0.42, UX1 + 0.01, UY + 0.5, ucz, Math.PI / 2, 3);
    P.windows(UZ1 - UZ0 - 0.4, 0.42, UX0 - 0.01, UY + 0.5, ucz, -Math.PI / 2, 3);
    box(UX1 - UX0 + 0.3, 0.1, UZ1 - UZ0 + 0.3, gun, ucx, UY + UH, ucz, { dirt: 0 });                  // the room's eave
    box(UX1 - UX0 - 0.3, 0.03, UZ1 - UZ0 - 0.3, teamRoof, ucx, UY + UH + 0.1, ucz, { dirt: 0, cast: false });
    runStrip([UX0 - 0.15, UZ1 + 0.17], [UX1 + 0.15, UZ1 + 0.17], UY + UH - 0.02);
    L.railing([[CX0 + 0.1, CZ1 - 0.08], [CX1 - 0.1, CZ1 - 0.08]], UY, { h: 0.5, mat: gun, spacing: 0.6 });
    { const mx = UX0 + 0.35, mz = UZ0 + 0.35, my = UY + UH + 0.1;
      cyl(0.08, 3.0, P.steelD, mx, my, mz, { seg: 10, dirt: 0 });
      for (const y of [my + 1.2, my + 2.1]) box(0.55, 0.04, 0.04, P.steelD, mx, y, mz, { dirt: 0 });
      cyl(0.015, 1.0, M.steel, mx + 0.24, my + 2.1, mz, { seg: 6, dirt: 0 });
      lampBeacon(mx, my + 3.08, mz); mark('beacon', mx, my + 3.08, mz);
      const dish = new THREE.SphereGeometry(0.3, 20, 8, 0, Math.PI * 2, 0, 0.9); dish.translate(0, -0.3, 0);
      const dm = mesh(dish, M.paint('#c7c2b6', { rivets: false }), UX1 - 0.3, my + 0.55, UZ0 + 0.4, { rx: -0.9, dirt: 0 }); dm.material = dm.material.clone(); dm.material.side = THREE.DoubleSide;
      cyl(0.04, 0.4, P.steelD, UX1 - 0.3, my, UZ0 + 0.25, { seg: 8, dirt: 0 }); }
    flood(CX1 - 0.15, CZ1 - 0.15, 0.4, 0.35, 2.4, CH + 0.24);
    // the conduits from the cabin under the roof to the rack trays; a transformer in front of the cabin
    P.conduit([[CX1 + 0.05, CH - 0.1, -2.35], [SX0 + 0.1, rh(-2.35) - 0.43, -2.35]], 0.05);
    P.conduit([[CX1 + 0.05, CH - 0.3, CZ1 - 0.15], [SX0 + 0.1, CH - 0.3, CZ1 - 0.15], [SX0 + 0.1, rh(0.4) - 0.43, 0.4]], 0.05);
    transformerYard(-3.2, 0.55, 0);
    P.conduit([[-3.2, 0.4, 0.1], [-3.2, 0.4, CZ1 + 0.02]], 0.05);
    // a bigger beacon than the kit's, so the mast tip reads at 45 px and lights up at night
    function lampBeacon(x, y, z) { L.lamp(x, y, z, '#' + P.glow.color.getHexString(), { shape: 'sphere', size: 0.13, intensity: 3, dist: 3, k: 4 }); }

    // the fenced yard in front: chain-link on gunmetal posts, a gate open in the middle, parking bays, two warbots
    const FZ = 4.4, FX = 4.4, FZ0 = 1.9;
    const meshTex = L.canvasTex(128, (g, n) => { g.fillStyle = 'rgba(120,128,136,0.32)'; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(165,172,180,1)'; g.lineWidth = 5;
      for (let k = -n; k < 2 * n; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + n, n); g.stroke(); g.beginPath(); g.moveTo(k, n); g.lineTo(k + n, 0); g.stroke(); } });
    const fenceM = new THREE.MeshStandardMaterial({ map: meshTex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5, depthWrite: true });
    function fence(a, b, h = 1.05) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), n = Math.max(1, Math.round(l / 1.1));
      for (let k = 0; k <= n; k++) { const t = k / n; box(0.07, h + 0.05, 0.07, gun, a[0] + dx * t, 0, a[1] + dz * t, { dirt: 0.4 }); }
      box(l, 0.05, 0.05, gun, (a[0] + b[0]) / 2, h, (a[1] + b[1]) / 2, { ry, dirt: 0 });
      const geo = new THREE.PlaneGeometry(l, h - 0.08); geo.translate(0, (h - 0.08) / 2 + 0.04, 0);
      const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * l / 0.5, u.getY(i) * (h - 0.08) / 0.5);
      meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping;
      const m = new THREE.Mesh(geo, fenceM); m.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); m.rotation.y = ry; m.castShadow = false; m.receiveShadow = false; L.getRoot().add(m);
      box(l, 0.04, 0.06, M.hazard, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, { ry, dirt: 0, cast: false });
    }
    fence([-FX, FZ0], [-FX, FZ]); fence([FX, FZ0], [FX, FZ]);
    fence([-FX, FZ], [-1.15, FZ]); fence([1.15, FZ], [FX, FZ]);
    // gate leaves swung open inward, gate posts with team lamps
    for (const s of [-1, 1]) {
      box(0.14, 1.4, 0.14, gun, s * 1.15, 0, FZ, { dirt: 0.3 });
      box(0.12, 0.12, 0.12, P.glow, s * 1.15, 1.4, FZ, nc);
      const g = group(s * 1.1, 0, FZ, s * 1.25);
      box(1.0, 0.05, 0.05, gun, -s * 0.5, 1.0, 0, { parent: g, dirt: 0 }); box(1.0, 0.05, 0.05, gun, -s * 0.5, 0.1, 0, { parent: g, dirt: 0 });
      box(0.05, 0.95, 0.05, gun, -s * 0.98, 0.1, 0, { parent: g, dirt: 0 });
      const geo = new THREE.PlaneGeometry(0.95, 0.88); geo.translate(-s * 0.5, 0.58, 0); const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1.9, u.getY(i) * 1.76);
      const m = new THREE.Mesh(geo, fenceM); g.add(m);
    }
    box(2.3, 0.045, 0.22, M.hazard, 0, 0, FZ - 0.05, { dirt: 0, cast: false });
    // parking bays in the yard and two warbots in them
    for (const x of [-3.5, -1.8]) box(0.05, 0.04, 1.4, M.paint('#d8d2bf', { rivets: false }), x, 0, 3.3, { dirt: 0, cast: false });
    warbot(-2.65, 3.25, 0.0, 1.0); warbot(2.4, 3.0, -0.5, 1.0);
    dust(0, 3.0, 7.5, 2.4, 0.3, 0.6);
    // floodlights on the yard's front corners and one over the gate
    flood(-4.15, 4.15, 2.3, 2.45, 2.4); flood(4.15, 4.15, 2.3, -2.45, 2.4);
    // a junction box at the shelter's front right
    P.junction(4.05, 2.2, -Math.PI / 2);
  }

  // ---------------------------------------------------------------- hero: a 3/4 presentation view
  if (HERO) {
    const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 200), az = 0.6, el = 0.52, d = 37;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(0, 1.3, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
  }
}

// The Plate Mill (Titanium; look B, "Big press", the owner's pick of Dec 24 2026; ART_GUIDE Batch 75): a four-column forging
// press in deep blue over a real pit, a hot curved plate on the die run out to the pit's open front. Deep blue is Plate's own
// color, pale silver Titanium's. Same pad, camera and power kit as the Refit Works (b/works.js); team color on the light
// strips and beacons only. The whole picture, or for the press at work (millDraw in js/plate.js):
//   ?part=bed   the same without the die table and its plate, their light left in (the ram stays up: all that shows of it is a
//               yellow band under the crown)
//   ?part=die   the die table and its hot plate alone, run out, the pit's rails over it cut out
//   ?part=ram   the ram alone, down on the plate, its rods and plunger up into the crown, nothing cut away
// The marks (die0, die1, ram0, ram1, land, top, kerb) are where those stand at each end of their way.
import { power } from './powerkit.js';
export default function (L) {
  const { box, cyl, hcyl, beam, pipe, hoop, pointLight, ao, mesh, sphere, group, M, THREE } = L;
  const part = new URLSearchParams(location.search).get('part');
  const P = power(L), nc = { dirt: 0, cast: false }, PI = Math.PI, night = L.TOD === 'night';
  L.seed(923);
  // ---- materials
  const gun = M.paint('#4a5056'), gunD = M.paint('#363b40', { rivets: false }), wall = M.paint('#a9adb0'), blueWall = M.paint('#344660');
  const roofB = M.ribbed('#374c6c'), yel = M.paint('#d0a536', { rivets: false });
  const plateB = M.paint('#344f80', { rivets: false, panelW: 512, panelH: 512, rough: 0.42, metal: 0.45 });       // Plate, finished
  const plateD = M.paint('#2d3f5e', { rivets: false, panelW: 512, panelH: 512, rough: 0.42, metal: 0.45 });
  const titan = M.paint('#b9bfc8', { rivets: false, panelW: 512, panelH: 512, rough: 0.36, metal: 0.55 });        // Titanium, raw slabs
  const rim = M.plain('#e3e9f2', 0.3, 0.7);
  // hot metal: brightest down the middle, scaling over dark red at its edges
  const hotTex = L.canvasTex(256, (g, n) => {
    g.fillStyle = '#7a1c08'; g.fillRect(0, 0, n, n);
    g.filter = 'blur(20px)'; g.fillStyle = '#ff5a16'; g.fillRect(26, 26, n - 52, n - 52); g.filter = 'blur(26px)'; g.fillStyle = '#ffb050'; g.fillRect(74, 74, n - 148, n - 148); g.filter = 'none';
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(70,16,6,${0.12 + L.rnd() * 0.3})`; g.fillRect(L.rnd() * n, L.rnd() * n, 3 + L.rnd() * 16, 2 + L.rnd() * 6); }
  });
  hotTex.wrapS = hotTex.wrapT = THREE.ClampToEdgeWrapping;
  const hot = new THREE.MeshStandardMaterial({ color: '#30120a', emissive: '#ffffff', emissiveMap: hotTex, emissiveIntensity: 1.05, roughness: 0.6 }); hot.userData.glow = '#8a5a44';
  // a plate: a thin slab with a bright worn edge and four bolts' heads
  function plate(w, d, x, y, z, mat = plateB, o = {}) {
    const g = group(x, y, z, o.ry || 0, o.parent); if (o.rx) g.rotation.x = o.rx; if (o.rz) g.rotation.z = o.rz;
    const t = o.t || 0.12;
    box(w, t * 0.6, d, rim, 0, 0, 0, { parent: g, dirt: 0 }); box(w - 0.05, t * 0.5, d - 0.05, mat, 0, t * 0.55, 0, { parent: g, dirt: 0 });
    if (o.bolts !== false) for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(0.07, 0.05, rim, a * (w / 2 - 0.2), t * 1.05, b * (d / 2 - 0.2), { parent: g, seg: 10, ...nc });
    return g;
  }
  function stack(n, w, d, x, z, mat, y0 = 0.16, t = 0.15) {
    for (const s of [-1, 1]) box(w + 0.1, 0.16, 0.22, M.wood, x, y0 - 0.16, z + s * d * 0.3, { dirt: 0.4 });
    for (let k = 0; k < n; k++) plate(w, d, x + L.R(-0.05, 0.05), y0 + k * t, z + L.R(-0.05, 0.05), typeof mat === 'function' ? mat(k) : mat, { t: t * 0.95, ry: L.R(-0.025, 0.025), bolts: k === n - 1 });
    ao(x, z, w + 0.2, d + 0.2, 0.5);
    return y0 + n * t;
  }
  function powerCorner(qx, qz, jx, jz) {
    box(1.35, 0.06, 1.0, P.dark, qx, 0, qz, nc);
    for (const [w, d, x, z] of [[1.35, 0.07, qx, qz - 0.5], [1.35, 0.07, qx, qz + 0.5], [0.07, 1.0, qx - 0.67, qz], [0.07, 1.0, qx + 0.67, qz]]) box(w, 0.07, d, M.hazard, x, 0, z, nc);
    P.transformer(qx, qz, 0); if (jx != null) { P.junction(jx, jz, 0); P.cable([qx + 0.28, 1.17, qz], [jx, 0.92, jz], 0.25, 8); }
  }

  // ============================================================ a real pit: the pad's top gets a hole
  const PX0 = -2.75, PX1 = 2.75, PZ0 = -1.6, PZ1 = 3.35, DEEP = 1.7, pcx = (PX0 + PX1) / 2, pcz = (PZ0 + PZ1) / 2, pw = PX1 - PX0, pd = PZ1 - PZ0;
  const padMesh = L.getRoot().children.find((o) => o.isMesh && Array.isArray(o.material)), top = padMesh.material[2];
  padMesh.material = padMesh.material.slice(); padMesh.material[2] = new THREE.MeshBasicMaterial({ visible: false });
  { const s = new THREE.Shape(); s.moveTo(-5, -5); s.lineTo(5, -5); s.lineTo(5, 5); s.lineTo(-5, 5); s.closePath();
    const h = new THREE.Path(); h.moveTo(PX0, -PZ1); h.lineTo(PX0, -PZ0); h.lineTo(PX1, -PZ0); h.lineTo(PX1, -PZ1); h.closePath(); s.holes.push(h);
    const geo = new THREE.ShapeGeometry(s); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 5) / 10, (uv.getY(i) + 5) / 10);
    geo.rotateX(-PI / 2); const m = mesh(geo, top, 0, 0, 0, { dirt: 0, cast: false }); m.userData.pad = true; }
  const pitW = M.rough('#8a857b');
  box(pw + 0.4, 0.1, pd + 0.4, M.plain('#17191b', 0.9), pcx, -DEEP - 0.1, pcz, nc);
  box(0.2, DEEP, pd, pitW, PX0 - 0.1, -DEEP, pcz, nc); box(0.2, DEEP, pd, pitW, PX1 + 0.1, -DEEP, pcz, nc); box(pw, DEEP, 0.2, pitW, pcx, -DEEP, PZ0 - 0.1, nc);
  // the kerb round it, hazard striped
  for (const [w, d, x, z] of [[pw + 0.7, 0.3, pcx, PZ0 - 0.15], [pw + 0.7, 0.3, pcx, PZ1 + 0.15], [0.3, pd, PX0 - 0.15, pcz], [0.3, pd, PX1 + 0.15, pcz]]) box(w, 0.14, d, M.hazard, x, 0, z, { dirt: 0 });

  // ============================================================ the press
  const CX = 2.05, ZB = -2.45, ZF = 0.25, ZC = (ZB + ZF) / 2, TOP = 3.95;
  for (const s of [-1, 1]) for (const z of [ZB, ZF]) {
    box(1.0, 0.4, 0.9, gun, s * (CX + 0.75), 0, z, { dirt: 0.3 });
    box(0.62, TOP, 0.62, plateD, s * (CX + 0.75), 0.3, z, { dirt: 0.2 }); box(0.68, 0.3, 0.68, M.hazard, s * (CX + 0.75), 1.0, z, { dirt: 0 });
  }
  // the crown: a deep blue block with a pale face plate, three great cylinders on it
  box(6.5, 1.15, 3.35, plateB, 0, TOP, ZC, { dirt: 0 });
  box(6.6, 0.24, 3.45, M.hazard, 0, TOP, ZC, nc);
  box(6.1, 0.1, 2.95, blueWall, 0, TOP + 1.15, ZC, { dirt: 0 });
  for (const x of [-2.0, 2.0]) { cyl(0.8, 0.75, titan, x, TOP + 1.2, ZC, { seg: 36, dirt: 0 }); cyl(0.42, 0.3, M.chrome, x, TOP + 1.95, ZC, { seg: 24, dirt: 0 }); hoop(0.81, 0.05, gun, x, TOP + 1.35, ZC); }
  cyl(1.05, 0.95, titan, 0, TOP + 1.2, ZC, { seg: 44, dirt: 0 }); cyl(0.62, 0.35, M.chrome, 0, TOP + 2.15, ZC, { seg: 30, dirt: 0 }); hoop(1.06, 0.06, gun, 0, TOP + 1.42, ZC); hoop(1.06, 0.05, P.glow, 0, TOP + 1.95, ZC, { cast: false });
  pipe([[-1.2, TOP + 1.75, ZC], [-1.0, TOP + 1.75, ZC]], 0.13, yel); pipe([[1.0, TOP + 1.75, ZC], [1.25, TOP + 1.75, ZC]], 0.13, yel);
  box(6.5, 0.08, 0.06, P.glow, 0, TOP + 1.08, ZC + 1.7, nc); P.windows(2.0, 0.34, 0, TOP + 0.5, ZC + 1.69, 0, 5);
  for (const x of [-3.1, 3.1]) P.beacon(x, TOP + 1.35, ZC + 1.4);
  // the ram: chrome guides and the upper die, up
  const ram = [], die = [];
  for (const x of [-1.4, 1.4]) ram.push(cyl(0.24, 1.2, M.chrome, x, 2.8, ZF - 0.6, { seg: 18, dirt: 0 }));
  ram.push(box(3.7, 0.55, 2.0, titan, 0, 2.55, ZC, { dirt: 0 }), box(3.7, 0.14, 0.1, yel, 0, 2.6, ZC + 1.02, nc));
  // the lower die, run out into the open front of the pit with a hot curved plate on it
  die.push(box(4.3, 0.7, 2.6, gun, 0, -DEEP, 1.75, { dirt: 0.2 }), box(4.32, 0.14, 0.06, yel, 0, -DEEP + 0.5, 3.06, nc));
  const rails = [-1, 1].map((s) => box(0.14, 0.12, pd - 0.1, M.chrome, s * 1.9, -DEEP + 0.75, pcz, nc));
  // the plate: a curved shoulder shell, hump up, over the die's dark former
  { const y = -DEEP + 0.05, rr = 1.75, a = 1.08, zc = 1.75, len = 1.9;
    const g = new THREE.CylinderGeometry(rr, rr, len, 44, 1, true, -a, 2 * a); g.rotateX(-PI / 2); const m = new THREE.Mesh(g, hot); hot.side = THREE.DoubleSide; m.position.set(0, y, zc); m.castShadow = true; L.getRoot().add(m); die.push(m);
    const f = new THREE.CylinderGeometry(rr - 0.14, rr - 0.14, len + 0.3, 44, 1, false); f.rotateX(-PI / 2); die.push(mesh(f, gunD, 0, y, zc, { dirt: 0 }));
    const rimHot = M.emit('#ffb060', 1.5); for (const e of [-1, 1]) { const t = new THREE.TorusGeometry(rr - 0.04, 0.06, 8, 44, 2 * a); t.rotateZ(PI / 2 - a); die.push(mesh(t, rimHot, 0, y, zc + e * len / 2, { dirt: 0, cast: false })); } }
  for (const s of [-1, 0, 1]) box(1.5, 0.1, 0.06, M.hazard, s * 1.8, -0.5, PZ0 + 0.02, nc);
  pointLight('#ff7a3a', night ? 9 : 8, 0, 0.4, 0.1, 5.5); pointLight('#ff7a3a', 3, 0, 1.0, 3.0, 4);
  ao(-CX - 0.75, ZC, 1.0, 3.6, 0.45); ao(CX + 0.75, ZC, 1.0, 3.6, 0.45);

  // ============================================================ round it: raw slabs left, finished Plate right, a cabin
  stack(3, 1.25, 1.5, -4.0, 2.55, titan, 0.16, 0.24); stack(6, 1.25, 1.6, 4.0, 2.75, plateB, 0.16, 0.15);
  box(1.35, 1.7, 1.3, wall, -4.0, 0, -3.75); box(1.5, 0.12, 1.45, roofB, -4.0, 1.7, -3.75, { dirt: 0 }); P.windows(1.0, 0.45, -4.0, 0.95, -3.08, 0, 3); box(1.45, 0.05, 0.05, P.glow, -4.0, 1.68, -3.0, nc);
  cyl(0.6, 1.9, titan, 4.0, 0, -3.8, { seg: 30, dirt: 0.5 }); sphere(0.6, titan, 4.0, 1.9, -3.8, { dome: true }); hoop(0.61, 0.05, P.glow, 4.0, 1.5, -3.8, { cast: false }); pipe([[3.5, 1.5, -3.5], [2.9, 1.9, -2.6], [2.9, 3.5, -2.2]], 0.11, yel);
  powerCorner(-3.9, 4.25, -2.6, 4.3); P.flood(4.6, 4.4, 1.9, -0.6);
  L.mark('hot', 0, 0.2, 2.1);

  // ============================================================ the press at work: what moves, and where it goes
  // The die table runs back under the ram on its rails (BACK); the ram comes down on the plate (DROP: its face is hollowed to
  // the plate's curve, HOLLOW deep).
  const BACK = 2.0, HOLLOW = 0.28, DROP = 2.45 + HOLLOW;
  L.mark('die0', 0, -1, 1.75); L.mark('die1', 0, -1, 1.75 - BACK); L.mark('ram0', 0, 2.55, ZC + 1); L.mark('ram1', 0, 2.55 - DROP, ZC + 1);
  L.mark('ramL0', -1.85, 2.55, ZC + 1); L.mark('ramL1', -1.85, 2.55 - DROP, ZC + 1); L.mark('dieL0', -2.15, -1, 1.75); L.mark('dieL1', -2.15, -1, 1.75 - BACK);
  L.mark('land', 0, 0, ZC + 1.1); L.mark('landL', -1.6, 0, ZC + 1.1); L.mark('crown', 0, TOP, ZC + 1.725); L.mark('kerb', 0, 0.14, PZ1);
  if (!part) return;
  const meshes = (list) => { const o = new Set(); for (const g of list) g.traverse((c) => o.add(c)); return o; };
  if (part === 'bed') { for (const o of meshes(die)) o.layers.set(1); return; } // (out of the camera's sight and the shadows; the light it throws stays: applyTOD)
  if (part === 'ram') {
    for (const o of ram) o.visible = false;
    ram.length = 0;
    const g = group(0, 2.55 - DROP, ZC), H = 1.1, W = 1.85, r = 1.75, aw = Math.sqrt(r * r - (r - HOLLOW) ** 2), a = Math.asin(aw / r);
    const face = (h, dn) => { const s = new THREE.Shape(); s.moveTo(-W, dn); s.lineTo(-aw, dn); s.absarc(0, dn + HOLLOW - r, r, PI / 2 + a, PI / 2 - a, true); s.lineTo(W, dn); if (h) { s.lineTo(W, h); s.lineTo(-W, h); } else { s.lineTo(W, dn + 0.14); s.lineTo(aw, dn + 0.14); s.absarc(0, dn + 0.14 + HOLLOW - r, r, PI / 2 - a, PI / 2 + a, false); s.lineTo(-W, dn + 0.14); } s.closePath(); return s; };
    const slab = (s, d, mat, z) => { const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 24 }); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2); return mesh(geo, mat, 0, 0, z, { parent: g, dirt: 0 }); };
    slab(face(H, 0), 2.0, titan, -1); slab(face(0, 0.05), 0.1, yel, 0.97);
    box(3.3, 0.08, 1.6, gunD, 0, H, 0, { parent: g, dirt: 0 });
    for (const s of [-1, 1]) for (const z of [-0.6, 0.6]) cyl(0.11, 0.08, rim, s * 1.45, H + 0.08, z, { parent: g, seg: 12, ...nc });
    cyl(0.86, 0.2, gun, 0, H + 0.08, 0, { parent: g, seg: 36, dirt: 0 }); cyl(0.62, 5, M.chrome, 0, H + 0.2, 0, { parent: g, seg: 36, dirt: 0 });
    for (const x of [-1.4, 1.4]) { cyl(0.36, 0.14, gun, x, H + 0.08, 0.35, { parent: g, seg: 20, dirt: 0 }); cyl(0.24, 5, M.chrome, x, H + 0.15, 0.35, { parent: g, seg: 20, dirt: 0 }); }
    ram.push(g);
  } else {
    L.getRenderer().localClippingEnabled = true; // (the die's round former ends at the pit's floor)
    for (const o of meshes(die)) { o.material = o.material.clone(); o.material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), DEEP)]; }
  }
  // Only the part itself is drawn: from the first picture on (after the time of day's lights are set out) the rest keeps its
  // shadows and draws nothing, but for the rails, which cut the table. In the glow's picture the pad's black top covers the pit
  // (its hole is there for the beauty alone), so only the plate's crest glows, and the plate alone must glow the same.
  const keep = meshes(part === 'ram' ? ram : die), none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), hide = new THREE.MeshBasicMaterial({ colorWrite: false });
  L.getScene().onBeforeRender = () => {
    const glows = part === 'die' && L.getRenderer().toneMapping === THREE.NoToneMapping;
    L.getRoot().traverse((o) => {
      if (!o.isMesh || keep.has(o)) return;
      if (o.userData.decal) { o.visible = false; return; }
      const cut = glows || (part === 'die' && rails.includes(o));
      o.material = cut ? hide : none; o.renderOrder = cut ? -10 : 0;
    });
  };
}

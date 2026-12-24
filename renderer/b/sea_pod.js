// The Carrier's drop pod as it comes down to the ocean floor (js/ocean-robots-ui.js: seaPod): a pressure capsule in the Dry Suits' materials (drykit.js),
// seen from a little above, as the buildings are; no ground, no shadow. 6 world units across the frame.
//   ?v=fall   sinking under its two lift bags, its feet folded; down: on the floor, its feet out, the bags gone
import { kit } from './robkit.js';
import { dryKit } from './drykit.js';
export const config = { pad: false, size: 512 };
export default function (L) {
  const { M, THREE } = L, part = new URLSearchParams(location.search).get('v') || 'down'; L.seed(733);
  const R = kit(L, 0, 0), K = dryKit(L, R), { k, O, E, surf, orange, rubber, dark, black, steel, bright, brass, bottle, haz } = K;
  const W = 6, el = 38 * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100); cam.position.set(0, Math.sin(el) * 30 + 1.3, Math.cos(el) * 30); cam.lookAt(0, 1.3, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  const P = 1 / k, lit = (hex, i) => { const m = M.emit(hex, i).clone(); return m; }, turn = (p, m, o) => K.turn(p.map(([r, h]) => [r * P, h]), 0, 0, m, o);
  const hull = surf('hull', { hex: '#66727b', rough: 0.42, metal: 0.42, e: 0.5, blot: 0.12, stains: [['122,70,34', 22, 0.24, 6, 30], ['20,26,30', 30, 0.25, 10, 50]], chips: 24, bump: 1.2 }), white = surf('white', { hex: '#c9cdc4', rough: 0.45, metal: 0.05, e: 0.4, blot: 0.12, stains: [['90,70,50', 24, 0.24, 6, 30]], chips: 20 });
  const y0 = part === 'down' ? 0.42 : 0.3;
  // the hull: a squat bell in three rings, orange seals between them, a domed crown with its hatch
  turn([[0, y0], [0.86, y0], [1.02, y0 + 0.1], [1.06, y0 + 0.34], [1.02, y0 + 0.7]], hull); turn([[1.03, y0 + 0.66], [1.12, y0 + 0.7], [1.12, y0 + 0.8], [1.03, y0 + 0.84]], orange); turn([[1.02, y0 + 0.8], [0.98, y0 + 1.24]], white);
  turn([[0.99, y0 + 1.22], [1.08, y0 + 1.25], [1.08, y0 + 1.36], [0.96, y0 + 1.4]], orange); turn([[0.97, y0 + 1.36], [0.9, y0 + 1.62], [0.74, y0 + 1.86], [0.5, y0 + 2.02], [0.3, y0 + 2.08], [0, y0 + 2.08]], hull); turn([[0.42, y0 + 2.04], [0.46, y0 + 2.12], [0.36, y0 + 2.18], [0, y0 + 2.18]], steel);
  for (const h of [y0 + 0.3, y0 + 0.62]) for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; L.sphere(0.032, bright, Math.cos(a) * 1.06, h, Math.sin(a) * 1.06, { parent: K.G, dirt: 0 }); }
  // amber lights round its middle, a porthole and the cargo hatch in front, bottles strapped in between
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 6.283; const m = L.box(0.34, 0.09, 0.05, lit('#ffae3a', 1.5), Math.cos(a) * 1.02, y0 + 1.0, Math.sin(a) * 1.02, { parent: K.G, dirt: 0, ry: Math.PI / 2 - a }); void m; }
  { const g = L.group(0, y0 + 0.36, 1.03, 0, K.G); L.box(0.62, 0.5, 0.1, E(M.plain('#23292d', 0.6, 0.4), 0.4), 0, -0.24, 0, { parent: g, dirt: 0 }); L.box(0.62, 0.07, 0.13, orange, 0, 0.24, 0, { parent: g, dirt: 0 }); for (const s of [-1, 1]) L.box(0.07, 0.5, 0.13, orange, s * 0.3, -0.24, 0, { parent: g, dirt: 0 }); L.box(0.4, 0.05, 0.04, haz, 0, -0.02, 0.06, { parent: g, dirt: 0 }); }
  for (const a of [0.42, 2.72, 3.9, 5.5]) { const x = Math.cos(a) * 1.16, z = Math.sin(a) * 1.16; const p = [[0.02, 0.0], [0.13, 0.03], [0.17, 0.12], [0.17, 0.78], [0.12, 0.92], [0.05, 0.98], [0.05, 1.06], [0, 1.06]]; const e = new THREE.LatheGeometry(p.map(([r, h]) => new THREE.Vector2(r, h)), 24); L.mesh(e, bottle, x, y0 + 0.02, z, { parent: K.G, dirt: 0 }); for (const h of [0.24, 0.62]) { const t = new THREE.CylinderGeometry(0.185, 0.185, 0.09, 24); L.mesh(t, orange, x, y0 + h, z, { parent: K.G, dirt: 0 }); } }
  // its feet: three legs on pads
  for (const a of [0.95, 2.19, 4.71]) { const o = part === 'down' ? 1 : 0.35, x = Math.cos(a), z = Math.sin(a), r1 = 1 + 0.62 * o; L.beam([x * 0.92, y0 + 0.42, z * 0.92], [x * r1, 0.1 + (1 - o) * 0.3, z * r1], 0.13, 0.13, steel, { parent: K.G }); L.beam([x * 0.9, y0 + 0.12, z * 0.9], [x * (r1 - 0.2), 0.16 + (1 - o) * 0.3, z * (r1 - 0.2)], 0.08, 0.08, orange, { parent: K.G }); L.cyl(0.24, 0.09, dark, x * r1, (1 - o) * 0.3, z * r1, { parent: K.G, dirt: 0, seg: 24 }); L.hoop(0.24, 0.035, orange, x * r1, 0.09 + (1 - o) * 0.3, z * r1, { parent: K.G }); }
  // two work lamps on the crown's edge, looking out and down
  for (const s of [-1, 1]) { const g = L.group(s * 0.62, y0 + 1.68, 0.56, 0, K.G); g.rotation.set(0.5, s * 0.5, 0); const h = new THREE.CylinderGeometry(0.17, 0.12, 0.26, 24); h.rotateX(Math.PI / 2); L.mesh(h, dark, 0, 0.06, 0.02, { parent: g, dirt: 0 }); const e = new THREE.CylinderGeometry(0.14, 0.14, 0.03, 24); e.rotateX(Math.PI / 2); L.mesh(e, M.emit('#eafff6', 2.2), 0, 0.06, 0.17, { parent: g, dirt: 0 }); const t = new THREE.TorusGeometry(0.165, 0.028, 8, 28); L.mesh(t, orange, 0, 0.06, 0.16, { parent: g, dirt: 0 }); }
  L.cyl(0.05, 0.3, steel, 0, y0 + 2.18, 0, { parent: K.G, dirt: 0 }); L.sphere(0.1, M.emit('#ffae3a', 2.2), 0, y0 + 2.54, 0, { parent: K.G, dirt: 0 }); L.mark('beacon', 0, y0 + 2.54, 0, K.G); L.mark('foot', 0, 0, 0, K.G);
  if (part === 'fall') for (const s of [-1, 1]) { // the lift bags: ribbed orange drums on short slings
    const g = L.group(s * 0.72, y0 + 2.75, -0.1, 0, K.G); g.rotation.z = -s * 0.16; const n = [], bag = surf('bag', { hex: '#ff8a2e', rough: 0.55, metal: 0.02, e: 0.75, blot: 0.08 }); for (let i = 0; i <= 40; i++) { const t = i / 40, r = i % 40 === 0 ? 0 : 0.56 * Math.sin(Math.PI * t) ** 0.4 * (1 - 0.05 * Math.abs(Math.sin(t * 5 * Math.PI))); n.push(new THREE.Vector2(r, t * 1.05)); }
    L.mesh(new THREE.LatheGeometry(n, 40), bag, 0, 0, 0, { parent: g, dirt: 0.1 }); for (const h of [0.3, 0.74]) { const t = new THREE.TorusGeometry(0.55, 0.035, 8, 40); t.rotateX(Math.PI / 2); L.mesh(t, white, 0, h, 0, { parent: g, dirt: 0 }); } for (const a of [0.6, 2.5, 4.4]) L.beam([s * 0.72 + Math.cos(a) * 0.4, y0 + 2.86, -0.1 + Math.sin(a) * 0.4], [s * 0.5, y0 + 1.9, 0], 0.035, 0.035, black, { parent: K.G });
  }
  K.finish('sea');
}

// The Command Base packing up onto its truck (played backward to set up again), in the buildings' camera on the usual
// pad, so frame 0 is the standing base (b/hq.js itself, its parts sorted into groups by where they stand and moved) and
// the last frame the loaded truck, facing the camera. ?p=0..1 how far; ?v= the truck's look (mcbkit.js); ?part=pad the
// empty pad alone (it fades out as the truck drives off). Compose with compose.py.
import hq from './hq.js';
import { mcb } from './mcbkit.js';
export default function (L) {
  const { THREE } = L, q = new URLSearchParams(location.search), p = +(q.get('p') || 0), v = q.get('v') || 'b';
  const root = L.getRoot(), own = new Set(root.children), clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const step = (a, b) => ease((p - a) / (b - a)), CZ = -0.85, SC = 0.56;
  if (q.get('part') === 'pad') return;
  L.getRenderer().clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.6)];               // (what has sunk below the pad is gone)
  hq(L); root.updateMatrixWorld(true);
  const G = { cable: [], mast: [], block: [], wall: [], bastion: [], yard: [] };
  for (const c of [...root.children]) {
    if (own.has(c)) continue;
    const b = new THREE.Box3().setFromObject(c), m = b.getCenter(new THREE.Vector3()), r = Math.hypot(m.x, m.z - CZ);
    const corner = Math.hypot(Math.abs(m.x) - 3.32, Math.abs(m.z) - 3.32);
    if (c.userData.decal) { c.material.opacity *= 1 - step(0.15, 0.5); continue; }
    const small = Math.abs(m.x) > 1.9 && Math.abs(m.z - CZ) < 1.5 && b.max.y < 2.7;            // (docks, drums and the transformer, close by the block)
    const slung = b.min.y > 2.2 && (r > 2.2 || b.max.x - b.min.x > 2.4 || (b.max.y > 5.6 && b.min.y < 5));         // (the mast's cables)
    const strand = (m.y > 3.15 && r > 2.05) || (m.y > 4.15 && m.y < 7 && r > 1.35);
    G[strand || slung && m.y < 6.5 && b.max.y < 7.6 && r > 0.9 ? 'cable' : m.z > 4.45 || small ? 'yard' : m.y > 5.4 ? 'mast' : r < 2.95 && b.max.x - b.min.x < 6 ? 'block' : corner < 1.35 ? 'bastion' : Math.abs(m.x) > 3.5 || Math.abs(m.z) > 3.5 ? 'wall' : 'yard'].push(c);
  }
  const put = (list, x, y, z) => { const g = L.group(x, y, z); g.updateMatrixWorld(true); for (const c of list) g.attach(c); return g; };
  L.getScene().traverse((o) => { if (o.isPointLight) o.intensity *= 1 - step(0.1, 0.5); });
  // 1. the mast folds down into the roof
  const mast = put(G.mast, 0.45, 5.35, CZ - 0.35), mt = step(0, 0.3); mast.scale.set(1 - 0.25 * mt, 1 - 0.93 * mt, 1 - 0.25 * mt); if (mt >= 1) mast.visible = false;
  put(G.cable, 0, 0, 0).visible = mt < 0.08;
  // 2. the courtyard is cleared; the walls and the gun towers go down into the pad, one side after the other
  const yard = put(G.yard, 0, 0, 0), yt = step(0.05, 0.35); yard.scale.y = Math.max(0.001, 1 - yt); yard.visible = yt < 0.98;
  const wall = put(G.wall, 0, 0, 0), wt = step(0.2, 0.5); wall.position.y = -2.4 * wt; wall.visible = wt < 0.98;
  const bas = put(G.bastion, 0, 0, 0), bt = step(0.25, 0.6); bas.position.y = -3.1 * bt; bas.visible = bt < 0.98;
  // 3. the truck comes up under the block, and the block settles onto it
  const tt = step(0.4, 0.75), rig = L.group(0, -3.2 * (1 - tt), 0.1, -Math.PI / 2); rig.scale.set(SC, SC, SC); rig.visible = tt > 0.02;
  const done = p >= 0.999, t = mcb(L, { v, parent: rig, load: done }), [bx, by, , bs] = t.userData.block;
  const blk = put(G.block, 0, 0, CZ), st = step(0.45, 0.9), k = 1 + (SC * bs * 1.02 - 1) * st;
  blk.scale.set(k, k * (1 - 0.42 * st), k); blk.position.set(0, by * SC * tt * st, CZ + (0.1 + bx * SC - CZ) * st); blk.visible = !done;
}

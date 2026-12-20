// Design options for the Murmur dead (js/render.js drawMurmurBody: a fallen Scuttler or Brute lying where it died until
// the others drag it off, and the body one of them drags). The game's own Murmur (murmur_moles.js c=swarmer|brute) laid
// down dead: the crystal gone dark (charge=0), the star closed; straight down, facing +x like the living sprites, on a
// shadow catcher (the body lies on the ground), in a frame a little wider than the living one (SPRITE_W x 1.2).
//   ?d=a  Fallen: rolled onto its side, the spade hands limp, the crystal dark
//   ?d=b  Spent: belly-down and sagging, the last of its charge an ember in the geodes, shards broken off beside it
//   ?d=c  Overturned: on its back, hands curled up, dust on its fur
// Jobs: dead:::dead-swarmer-a:c=swarmer&d=a&charge=0   (c=brute for the Brute; v=b with charge=0.15)
import core, { SPRITE_W } from './murmur_moles.js';
import { molekit } from './murmur_moleskit.js';
const P = new URLSearchParams(location.search);
const V = P.get('d') || 'a', C = P.get('c') || 'swarmer';
export const config = { pad: false, size: 512 };

export default function (L) {
  core(L);
  const K = molekit(L), { THREE } = K, root = L.getRoot();
  L.seed(6600 + V.charCodeAt(0) + C.length);
  const W = SPRITE_W[C] * 1.2;
  const body = root.children.find((o) => o.isGroup);
  const pv = new THREE.Group(); root.add(pv); pv.attach(body);
  if (V === 'a') { pv.rotation.x = Math.PI / 2 * 0.92; pv.rotation.y = 0.15; }
  else if (V === 'b') { pv.scale.set(1, 0.78, 1.06); pv.rotation.z = -0.06; }
  else { pv.rotation.x = Math.PI * 0.96; pv.rotation.y = -0.1; }
  pv.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pv);
  pv.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y - (V === 'c' ? 0.06 : 0.02), -(bb.min.z + bb.max.z) / 2);
  const s = SPRITE_W[C] / 5.8;
  if (V === 'b') {
    // shards broken off it, lying in the dirt beside the body, dark
    for (const [x, z, a] of [[-0.9, 1.0, 0.4], [0.5, -1.15, -0.6], [-1.6, -0.6, 2.2]]) K.shard(null, [x * s, 0.05 * s, z * s], [Math.cos(a), 0.18, Math.sin(a)], 0.55 * s, 0.11 * s, K.XTAL, { collar: false });
  }
  if (V === 'c') {
    // a skin of pale dust over it: a few dust motes and a flattened scuff of soil
    const dust = new THREE.MeshStandardMaterial({ color: '#8f7d68', roughness: 1, transparent: true, opacity: 0.85 });
    for (let k = 0; k < 18; k++) { const a = L.rnd() * 6.28, r = (1.2 + L.rnd() * 0.9) * s; const g = new THREE.DodecahedronGeometry(0.06 * s * (0.6 + L.rnd()), 0); L.mesh(g, dust, Math.cos(a) * r * 1.4, 0.02, Math.sin(a) * r, { dirt: 0 }); }
  }
  // the ground it lies on catches its shadow
  const sg = new THREE.PlaneGeometry(40, 40); sg.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: 0.42 })); sh.receiveShadow = true; sh.position.y = 0.002; root.add(sh);
  L.getScene().traverse((o) => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = c.bottom = -W; c.right = c.top = W; c.updateProjectionMatrix(); } });
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100); cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  L.useCamera(cam);
}

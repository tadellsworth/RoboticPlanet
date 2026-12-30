// A real building or robot as a medal shows it: near the ground, on nothing (tools/medals/relief.py strikes it in metal).
//   ?of=pulseturret&rot=2&parts=base,head&cam=ahead,up,side&at=x,y,z&fov=24    of: the model in b/; parts: its layers, drawn as one
import * as THREE from 'three';
export const config = { pad: false };
export default async function (L) {
  const Q = new URLSearchParams(location.search), N3 = (k, d) => (Q.get(k) || d).split(',').map(Number), m = await import(`./${Q.get('of')}.js`), was = location.search;
  for (const part of (Q.get('parts') || '').split(',')) { if (part) { Q.set('part', part); history.replaceState(null, '', '?' + Q); } m.default(L); }
  history.replaceState(null, '', was);
  const c = N3('cam', '14,4,0'), at = N3('at', '0,2,0'), cam = new THREE.PerspectiveCamera(+(Q.get('fov') || 24), 1, 0.1, 200);
  cam.position.set(c[2], c[1], c[0]); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
}

// The Command Base on the move, straight down, facing +x, framed 20 units across like the Crawler (compose_any.py --b1 6
// --b2 16). ?v=a|b|c the look (mcbkit.js), ?f=0..3 the wheels' or tracks' frame, ?view=hero a 3/4 shot.
import { mcb } from './mcbkit.js';
export const config = { pad: false, size: 1024 };
export default function (L) {
  const { THREE } = L, p = new URLSearchParams(location.search), W = 20;
  L.seed(2311);
  if (p.get('view') === 'hero') {
    const cam = new THREE.PerspectiveCamera(26, 1, 0.5, 200); cam.position.set(24, 24, 27); cam.lookAt(0, 1, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  } else {
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100);
    cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    L.getScene().traverse(o => { if (o.isDirectionalLight) o.intensity *= o.castShadow ? 0.62 : 0.6; if (o.isHemisphereLight) o.intensity *= 0.75; });
  }
  mcb(L, { v: p.get('v') || 'a', f: +(p.get('f') || 0) });
}

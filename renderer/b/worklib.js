// Working-loop layers: keep only the parts that move or change, in exactly their place on the building image.
//   moving: Set of meshes/groups to keep.
//   shadows: true -> every other surface (pad included) becomes a shadow catcher, so the moving parts' shadows land
//            on the building; static parts stop casting (their shadows are already in the base image).
//   otherwise every other surface is depth only (it hides what it should hide, draws nothing).
export function workLayer(L, moving, { shadows = false, shadowOpacity = 0.5 } = {}) {
  const { THREE } = L;
  const keep = new Set();
  for (const o of moving) o.traverse(c => keep.add(c));
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
  const catcher = new THREE.ShadowMaterial({ opacity: shadowOpacity });
  L.getRoot().traverse(o => {
    if (!o.isMesh || keep.has(o)) return;
    if (o.visible) o.userData.lamp = [o.material].flat().find((m) => m.userData && m.userData.glow); // (it still lights what moves beside it: applyTOD)
    if (o.userData.decal) { o.visible = false; return; }
    if (shadows && o.visible) { o.material = catcher; o.castShadow = false; o.receiveShadow = true; }
    else { o.material = depthOnly; o.renderOrder = -10; }
  });
  if (!shadows) L.hidePad();
}
// hide the moving parts (for <building>-base)
export function hideParts(moving) { for (const o of moving) o.visible = false; }
// an emissive material at strength k*f whose bloom (glow pass colour) also scales with f
export function litMat(L, hex, k, f, fmax = 1.4) {
  const m = L.M.emit(hex, k * f).clone(), c = new L.THREE.Color(hex).multiplyScalar(Math.min(1, f / fmax));
  m.userData = { glow: '#' + c.getHexString() }; return m;
}

/**
 * A building's working loop, for its scene. `W.u`: how far through the loop this frame is, 0 to 1 (?f=k of ?n=N, 8 without n). `W.on`: this is the layer
 * of moving parts (?part=work); `W.base`: the picture without them (?part=base). `W.mv(o…)` says what moves (and gives back the first), `W.spin` turns
 * things about a point, `W.sin(k, at)` is a wave with k whole periods a loop. Call `W.done()` last.
 */
export function loop(L) {
  const q = new URLSearchParams(location.search), part = q.get('part'), n = +(q.get('n') || 8), f = +(q.get('f') || 0), u = part === 'work' ? f / n : 0, moving = [], { THREE } = L;
  const flat = (a) => a.flat(9).filter(Boolean);
  const W = {
    u, f, n, on: part === 'work', base: part === 'base',
    mv: (...o) => { moving.push(...flat(o)); return o[0]; },
    sin: (k = 1, at = 0) => Math.sin((u * k + at) * Math.PI * 2),
    fr: (x) => ((x % 1) + 1) % 1,
    spin: (list, at, axis, ang) => { const g = new THREE.Group(); g.position.set(...at); L.getRoot().add(g); g.updateMatrixWorld(true); for (const o of flat([list])) { o.updateWorldMatrix(true, true); g.attach(o); } g.rotation[axis] = ang; moving.push(g); return g; },
    done: () => { if (part === 'work') workLayer(L, moving); else if (part === 'base') hideParts(moving); },
  };
  return W;
}

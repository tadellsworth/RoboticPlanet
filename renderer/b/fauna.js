// Wildlife sprite concepts, options A (rendered 3D, like the robots and the Murmur) and C (?style=ink: the same models
// cel-shaded in three bands; the ink outline is added when the frames are finished). Built in units of the game's s
// (K.size * zoom), grown by G so the lights and shadows work at the usual scale.
//   ?c=songbird&pose=fly&f=0..5     top-down (camera straight down, facing +x), the flap-and-bound cycle (fauna_shapes POSES)
//   ?c=songbird&pose=perch&f=0..2   seen side on from a little above, facing right: still, pecking, looking round
//   ?c=hawk&pose=fly&f=0..7         top-down: soar, flex, flap up/down/low/recover, banked left/right
//   ?c=hinge&f=0..7                 top-down: walk 0..5 (tripod gait), 6 still, 7 plates opened wide
//   ?c=snowbird (as the songbird), ?c=vulture&f=0..7 (soar, rock L/R, flex, flap), ?c=owl|snowyowl&f=0..5 (glide, the beat),
//   ?c=goose&f=0..5 (the beat), ?c=beetle&f=0..7 (the ash beetle: walk 0..5, still, wing cases parted)
// The installed set (art/fauna, ART_GUIDE Batch 60) is rendered by tools/render_fauna.sh and finished by tools/install_fauna.py.
//   ?c=heron&pose=wade|fly          the heron's own rig (b/fauna_heron.js, Batch 63)
//   ?style=ink                      option C
import { molekit } from './murmur_moleskit.js';
import { WINGS, feathers, POSES, fold } from './fauna_shapes.js';
import { kin, KIN_FRAME } from './fauna_kin.js';
import { heron, HERON_FRAME } from './fauna_heron.js';

const Q = new URLSearchParams(location.search);
const C = Q.get('c') || 'songbird', POSE = Q.get('pose') || (C === 'hinge' || C === 'beetle' ? 'walk' : 'fly'), F = +(Q.get('f') || 0);
const INK = Q.get('style') === 'ink';
export const config = { pad: false, size: +(Q.get('n') || 512) };
const G = 4;
// frame width in s
export const FRAME = { songbird: { fly: 2.0, perch: 1.3 }, snowbird: { fly: 2.0, perch: 1.3 }, junglebird: { fly: 2.0, perch: 1.3 }, hawk: { fly: 2.1 }, vulture: { fly: 2.4 }, owl: { fly: 2.2 }, snowyowl: { fly: 2.2 },
  goose: { fly: 1.9 }, hinge: { walk: 1.35 }, beetle: { walk: 1.4 }, crow: { fly: 2.1, perch: 1.3 }, raven: { fly: 2.1 }, gull: { fly: 2.2, perch: 1.3 } };
// (Batch 61: the rest, from b/fauna_kin.js: [frame width in s, the body's centre x, and for side-on poses the ground's depth below
// the frame's centre]; the game's anchor is (0.5 - cx / W, 0.5 + depth * cos(0.42) / W))
for (const [k, poses] of Object.entries(KIN_FRAME)) for (const [p, v] of Object.entries(poses)) (FRAME[k] = FRAME[k] || {})[p] = v;
FRAME.heron = HERON_FRAME; // (the heron, b/fauna_heron.js: wading side on, flying top-down)
const SIDE = { perch: 1, side: 1, swim: 1, leap: 1, wade: 1 };

export default function (L) {
  const { THREE } = L;
  const K = molekit(L);
  const FR = FRAME[C][POSE], KIN = Array.isArray(FR), W = (KIN ? FR[0] : FR) * G;
  const side = !!SIDE[POSE];
  if (side) {
    // side on, from a little above (the game's perched birds are drawn side on), facing right
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100), el = 0.42;
    cam.position.set(0, 30 * Math.sin(el), 30 * Math.cos(el)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    L.getScene().traverse((o) => { if (o.isDirectionalLight && o.castShadow) { o.position.set(-8, 14, 9); o.intensity *= 0.85; } });
  } else K.camera(W);
  const root = KIN ? L.group(-FR[1] * G, -(FR[2] || 0) * G, 0) : L.group(0, side ? -0.22 * G : 0, 0); root.scale.setScalar(G);
  const hex = (h) => new THREE.Color(h);
  const tex = (n, draw, w = n) => { const c = document.createElement('canvas'); c.width = w; c.height = n; draw(c.getContext('2d'), w, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const ntex = (n, draw, w = n) => { const c = document.createElement('canvas'); c.width = w; c.height = n; draw(c.getContext('2d'), w, n); const h = c.getContext('2d').getImageData(0, 0, w, n).data, o = document.createElement('canvas'); o.width = w; o.height = n; const og = o.getContext('2d'), od = og.createImageData(w, n); const H = (x, y) => h[(Math.min(n - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255; for (let y = 0; y < n; y++) for (let x = 0; x < w; x++) { const gx = (H(x + 1, y) - H(x - 1, y)) * 3, gy = (H(x, y + 1) - H(x, y - 1)) * 3; let nx = -gx, ny = gy, nz = 1; const l = Math.hypot(nx, ny, nz); const i = (y * w + x) * 4; od.data[i] = (nx / l * 0.5 + 0.5) * 255; od.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; od.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; od.data[i + 3] = 255; } og.putImageData(od, 0, 0); return new THREE.CanvasTexture(o); };
  let sd = 9; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const mat = (o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, ...o }); m.envMapIntensity = 0.5; return m; };

  /* ---------- a feathered surface: a grid over a planform, cut to its feathers by the texture's alpha ---------- */
  // paint(g, X, Z): draw the feathers in planform coords (X(x), Z(z) map to the canvas); bend(x, z) -> [x, y, z]
  function featherSheet(box, paint, bend, o = {}) {
    const [x0, x1, z0, z1] = box, TW = 1024, TH = Math.round(TW * (z1 - z0) / (x1 - x0));
    const X = (x) => (x - x0) / (x1 - x0) * TW, Z = (z) => (z - z0) / (z1 - z0) * TH;
    const map = tex(TH, (g) => paint(g, X, Z, 'col'), TW);
    const nrm = ntex(TH, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, TW, TH); paint(g, X, Z, 'h'); }, TW);
    const nx = 80, nz = Math.max(8, Math.round(80 * (z1 - z0) / (x1 - x0)));
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz;
      pos.push(...bend(x, z)); uv.push(i / nx, 1 - j / nz);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    // keep normals facing up (the camera's side), whichever way the triangles wind
    // (and wind the triangles to face it too: a double-sided material turns a back face's normal round, which left the
    // mirrored wing lit from below, dark, Dec 2026)
    const N = geo.attributes.normal; let flip = 0; for (let k = 0; k < N.count; k++) flip += N.getY(k);
    if (flip < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
    map.flipY = true; nrm.flipY = true;
    const m = mat({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.8, o.mirror ? -0.8 : 0.8), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
    (o.parent || root).add(mesh); return mesh;
  }
  // one feather, as a leaf with a rounded tip; returns the path
  function leafPath(g, X, Z, base, tip, w, round = 1) {
    const d = [tip[0] - base[0], tip[1] - base[1]], Ln = Math.hypot(...d), n = [d[0] / Ln, d[1] / Ln], q = [-n[1], n[0]];
    const prof = (t) => { const a = t < 0.18 ? 0.45 + 0.55 * Math.sin(t / 0.18 * Math.PI / 2) : 1; const e = 1 - 0.35 * round; return t > e ? a * Math.sqrt(Math.max(0, 1 - Math.pow((t - e) / (1 - e), 2))) : a; };
    g.beginPath();
    for (let k = 0; k <= 20; k++) { const t = k / 20, wd = w * 0.5 * prof(t); const p = [base[0] + d[0] * t + q[0] * wd, base[1] + d[1] * t + q[1] * wd]; k ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1])); }
    for (let k = 20; k >= 0; k--) { const t = k / 20, wd = w * 0.5 * prof(t); g.lineTo(X(base[0] + d[0] * t - q[0] * wd), Z(base[1] + d[1] * t - q[1] * wd)); }
    g.closePath();
    return { n, q };
  }
  // paint a list of feathers: colour pass (fill, barbs, a pale or dark edge, shaft, barring) or height pass (stacked)
  function paintFeathers(list, pal, kind) {
    return (g, X, Z, pass) => {
      const px = X(1) - X(0);
      list.forEach((f, idx) => {
        const P = pal(f), { n, q } = leafPath(g, X, Z, f.base, f.tip, f.w, f.round ?? 1);
        if (pass === 'h') { const gr = g.createLinearGradient(X(f.base[0]), Z(f.base[1]), X(f.tip[0]), Z(f.tip[1])); const v = 40 + (idx % 6) * 25; gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, `rgb(${v + 40},${v + 40},${v + 40})`); g.fillStyle = gr; g.fill(); return; }
        const gr = g.createLinearGradient(X(f.base[0]), Z(f.base[1]), X(f.tip[0]), Z(f.tip[1]));
        gr.addColorStop(0, P.base); gr.addColorStop(0.6, P.fill); gr.addColorStop(1, P.tip || P.fill);
        g.fillStyle = gr; g.fill();
        g.save(); g.clip();
        // barbs: fine diagonal strokes off the shaft
        g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = Math.max(1, px * 0.003);
        const L = Math.hypot(f.tip[0] - f.base[0], f.tip[1] - f.base[1]);
        for (let t = 0.05; t < 1; t += 0.012 / L) { const m = [f.base[0] + (f.tip[0] - f.base[0]) * t, f.base[1] + (f.tip[1] - f.base[1]) * t]; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(m[0]), Z(m[1])); g.lineTo(X(m[0] + (q[0] * s + n[0] * 0.6) * f.w * 0.6), Z(m[1] + (q[1] * s + n[1] * 0.6) * f.w * 0.6)); g.stroke(); } }
        if (P.bars) { g.strokeStyle = P.bars; g.lineWidth = px * 0.014; for (let t = 0.28; t < 0.96; t += 0.13) { const m = [f.base[0] + (f.tip[0] - f.base[0]) * t, f.base[1] + (f.tip[1] - f.base[1]) * t]; g.beginPath(); g.moveTo(X(m[0] - q[0] * f.w), Z(m[1] - q[1] * f.w)); g.lineTo(X(m[0] + q[0] * f.w), Z(m[1] + q[1] * f.w)); g.stroke(); } }
        if (P.tipDark) { g.fillStyle = P.tipDark; g.beginPath(); g.arc(X(f.tip[0]), Z(f.tip[1]), f.w * px * 0.75, 0, 7); g.fill(); }
        // the edge
        g.strokeStyle = P.edge; g.lineWidth = px * 0.022; leafPath(g, X, Z, f.base, f.tip, f.w, f.round ?? 1); g.stroke();
        g.restore();
        g.strokeStyle = 'rgba(16,10,6,0.55)'; g.lineWidth = px * 0.005; leafPath(g, X, Z, f.base, f.tip, f.w, f.round ?? 1); g.stroke();
        g.strokeStyle = P.shaft || 'rgba(230,215,190,0.35)'; g.lineWidth = px * 0.004; g.beginPath(); g.moveTo(X(f.base[0]), Z(f.base[1])); g.lineTo(X(f.base[0] + (f.tip[0] - f.base[0]) * 0.9), Z(f.base[1] + (f.tip[1] - f.base[1]) * 0.9)); g.stroke();
      });
    };
  }

  /* ---------- birds ---------- */
  const BIRD = {
    songbird: {
      stations: [[-0.27, 0.02, 0.02, 0.02, 0.01], [-0.19, 0.085, 0.07, 0.07, 0.0], [-0.04, 0.125, 0.1, 0.12, 0.0], [0.1, 0.12, 0.095, 0.11, 0.01], [0.19, 0.085, 0.075, 0.07, 0.03], [0.25, 0.08, 0.08, 0.065, 0.04], [0.31, 0.07, 0.065, 0.05, 0.04], [0.35, 0.02, 0.02, 0.02, 0.035]],
      back: '#7a6046', belly: '#e2c896', crown: '#6e5440', streak: '#2e2016', pale: '#e8d6b2', bill: '#5a4a3a', billLen: 0.06, billR: 0.022, eye: [0.29, 0.045, 0.06],
      tail: { x0: -0.17, x1: -0.47, w0: 0.05, w1: 0.08, n: 6, col: '#5e4a36', edge: 'rgba(214,190,150,0.8)' },
    },
    hawk: {
      stations: [[-0.33, 0.03, 0.03, 0.03, 0.0], [-0.24, 0.1, 0.08, 0.08, 0.0], [-0.06, 0.13, 0.1, 0.12, 0.0], [0.1, 0.12, 0.1, 0.11, 0.01], [0.2, 0.085, 0.08, 0.07, 0.03], [0.27, 0.082, 0.075, 0.065, 0.035], [0.33, 0.05, 0.05, 0.04, 0.03], [0.36, 0.015, 0.015, 0.015, 0.025]],
      back: '#5a3c28', belly: '#e6d6b8', crown: '#6a4a32', streak: '#2a1a10', pale: '#d8c4a0', bill: '#3a3430', billLen: 0.07, billR: 0.026, eye: [0.3, 0.05, 0.06], hook: true,
      tail: { x0: -0.24, x1: -0.62, w0: 0.07, w1: 0.17, n: 9, col: '#b0623c', edge: 'rgba(240,226,200,0.6)', band: true },
    },
    // snow bunting: white below and on the wing, the back mottled black and buff, a warm buff cap
    snowbird: {
      stations: [[-0.27, 0.02, 0.02, 0.02, 0.01], [-0.19, 0.085, 0.07, 0.07, 0.0], [-0.04, 0.125, 0.1, 0.12, 0.0], [0.1, 0.12, 0.095, 0.11, 0.01], [0.19, 0.085, 0.075, 0.07, 0.03], [0.25, 0.08, 0.08, 0.065, 0.04], [0.31, 0.07, 0.065, 0.05, 0.04], [0.35, 0.02, 0.02, 0.02, 0.035]],
      back: '#d8cbb6', belly: '#f6f4ee', crown: '#c8925a', streak: '#2a2420', pale: '#f4efe4', bill: '#c8a878', billLen: 0.055, billR: 0.022, eye: [0.29, 0.045, 0.06],
      breast: null, cheek: '#d6a46c',
      tail: { x0: -0.17, x1: -0.47, w0: 0.05, w1: 0.08, n: 6, col: '#2a2420', edge: 'rgba(250,248,240,0.95)', tip: '#1c1816' },
    },
    // the junglebird (Emerald Caldera, after Hawaii's honeycreepers): scarlet, black-green wings and tail, a long curved bill
    junglebird: {
      stations: [[-0.27, 0.02, 0.02, 0.02, 0.01], [-0.19, 0.08, 0.07, 0.07, 0.0], [-0.04, 0.125, 0.105, 0.125, 0.0], [0.1, 0.125, 0.1, 0.115, 0.01], [0.19, 0.088, 0.08, 0.072, 0.03], [0.25, 0.082, 0.082, 0.066, 0.04], [0.31, 0.066, 0.062, 0.048, 0.04], [0.345, 0.024, 0.024, 0.022, 0.035]],
      back: '#a01a10', belly: '#b42a16', crown: '#b02012', streak: '#4e0a08', pale: '#d8502c', bill: '#e08a5c', billLen: 0.17, billR: 0.02, curve: 0.55, eye: [0.285, 0.045, 0.06],
      breast: null,
      tail: { x0: -0.17, x1: -0.45, w0: 0.05, w1: 0.08, n: 6, col: '#14291f', edge: 'rgba(70,140,96,0.8)', tip: '#0e1c16' },
    },
    // the vulture: dark brown, a small bare red head and a pale hooked bill, a short rounded tail
    vulture: {
      stations: [[-0.36, 0.03, 0.03, 0.03, 0.0], [-0.26, 0.1, 0.08, 0.08, 0.0], [-0.06, 0.135, 0.1, 0.12, 0.0], [0.1, 0.12, 0.1, 0.11, 0.01], [0.18, 0.075, 0.065, 0.06, 0.02], [0.22, 0.042, 0.042, 0.04, 0.025], [0.28, 0.045, 0.045, 0.038, 0.025], [0.32, 0.014, 0.014, 0.014, 0.02]],
      back: '#3a2e26', belly: '#2e241e', crown: '#3a2e26', streak: '#1a1412', pale: '#6a5a4a', bill: '#e8dcc4', billLen: 0.06, billR: 0.02, eye: [0.285, 0.04, 0.05], hook: true, cere: '#c87a66',
      breast: null, head: { x: 0.2, col: '#a65e50' },
      tail: { x0: -0.25, x1: -0.6, w0: 0.07, w1: 0.12, n: 10, col: '#3a2e26', edge: 'rgba(120,104,88,0.6)', tip: '#2a221c' },
    },
    // the owl: a big round head on a short body, a short tail; mottled brown above
    owl: {
      stations: [[-0.26, 0.03, 0.03, 0.03, 0.0], [-0.17, 0.1, 0.08, 0.08, 0.0], [-0.02, 0.14, 0.11, 0.12, 0.0], [0.1, 0.13, 0.1, 0.11, 0.01], [0.17, 0.12, 0.1, 0.1, 0.02], [0.24, 0.135, 0.11, 0.1, 0.03], [0.32, 0.11, 0.09, 0.08, 0.03], [0.37, 0.03, 0.03, 0.03, 0.02]],
      back: '#7c644a', belly: '#ccb48e', crown: '#6e5640', streak: '#2a2018', pale: '#d8c4a0', bill: '#3a3430', billLen: 0.03, billR: 0.018, eye: [0.33, 0.05, 0.07], disc: '#5e4d48',
      tail: { x0: -0.18, x1: -0.4, w0: 0.06, w1: 0.1, n: 8, col: '#7c644a', edge: 'rgba(214,190,150,0.8)', tip: '#5a4636', bars: 'rgba(42,32,24,0.5)' },
    },
    // the snowy owl: white, with dark bars and spots
    snowyowl: {
      stations: [[-0.26, 0.03, 0.03, 0.03, 0.0], [-0.17, 0.1, 0.08, 0.08, 0.0], [-0.02, 0.145, 0.11, 0.12, 0.0], [0.1, 0.135, 0.1, 0.11, 0.01], [0.17, 0.125, 0.1, 0.1, 0.02], [0.24, 0.14, 0.11, 0.1, 0.03], [0.32, 0.115, 0.09, 0.08, 0.03], [0.37, 0.03, 0.03, 0.03, 0.02]],
      back: '#f0f0ec', belly: '#fbfbf8', crown: '#f6f6f2', streak: '#5c5c64', pale: '#ffffff', bill: '#2a2a2e', billLen: 0.03, billR: 0.018, eye: [0.33, 0.05, 0.07], disc: '#e7e5e5',
      breast: 'rgba(92,92,100,0.5)', spots: true,
      tail: { x0: -0.18, x1: -0.4, w0: 0.06, w1: 0.1, n: 8, col: '#f0efea', edge: 'rgba(255,255,255,0.9)', tip: '#e4e2dc', bars: 'rgba(92,92,100,0.4)' },
    },
    // the Canada goose: grey-brown body, the long black neck and head stretched ahead, a white chinstrap, a white band over the
    // black tail
    goose: {
      stations: [[-0.40, 0.02, 0.02, 0.02, 0.0], [-0.32, 0.09, 0.06, 0.06, 0.0], [-0.12, 0.135, 0.09, 0.1, 0.0], [0.08, 0.125, 0.08, 0.09, 0.0], [0.2, 0.07, 0.05, 0.05, 0.01], [0.27, 0.038, 0.034, 0.034, 0.02], [0.42, 0.032, 0.03, 0.03, 0.02], [0.5, 0.046, 0.04, 0.035, 0.025], [0.58, 0.04, 0.035, 0.03, 0.025], [0.62, 0.015, 0.015, 0.015, 0.02]],
      back: '#7a6e60', belly: '#d8d0c0', crown: '#1e1c1a', streak: '#4a4038', pale: '#d8ccb8', bill: '#1a1816', billLen: 0.07, billR: 0.022, eye: [0.56, 0.04, 0.06],
      breast: null, neck: { x: 0.24, col: '#1e1c1a' }, chin: [0.5, 0.58], rump: [-0.33, -0.27],
      tail: { x0: -0.33, x1: -0.49, w0: 0.05, w1: 0.08, n: 8, col: '#1e1c1a', edge: 'rgba(90,84,76,0.6)', tip: '#161412' },
    },
    // (Batch 61) the crow and the raven: glossy black, a heavy bill; the raven's tail a wedge
    crow: {
      stations: [[-0.3, 0.03, 0.03, 0.03, 0.0], [-0.22, 0.09, 0.075, 0.075, 0.0], [-0.05, 0.12, 0.095, 0.11, 0.0], [0.1, 0.11, 0.095, 0.1, 0.01], [0.19, 0.08, 0.075, 0.065, 0.03], [0.26, 0.08, 0.075, 0.062, 0.035], [0.32, 0.055, 0.05, 0.045, 0.03], [0.35, 0.02, 0.02, 0.02, 0.025]],
      back: '#26242c', belly: '#1c1b20', crown: '#222026', streak: '#0c0c0e', pale: '#4e4a5a', bill: '#141316', billLen: 0.1, billR: 0.03, eye: [0.3, 0.05, 0.06],
      breast: null, gloss: true,
      tail: { x0: -0.22, x1: -0.55, w0: 0.06, w1: 0.11, n: 10, col: '#1c1b20', edge: 'rgba(90,88,110,0.55)', tip: '#121114' },
    },
    // (Batch 61) the gull: white, a pale grey mantle (on the wings), a yellow bill
    gull: {
      stations: [[-0.3, 0.03, 0.03, 0.03, 0.0], [-0.22, 0.09, 0.075, 0.075, 0.0], [-0.05, 0.12, 0.095, 0.11, 0.0], [0.1, 0.11, 0.09, 0.1, 0.01], [0.19, 0.075, 0.07, 0.06, 0.03], [0.26, 0.075, 0.07, 0.058, 0.035], [0.32, 0.05, 0.05, 0.042, 0.03], [0.35, 0.02, 0.02, 0.02, 0.025]],
      back: '#e8eae6', belly: '#fbfbf8', crown: '#f6f6f2', streak: '#c8ccce', pale: '#ffffff', bill: '#d8aa56', billLen: 0.1, billR: 0.024, eye: [0.29, 0.05, 0.06],
      breast: null,
      tail: { x0: -0.22, x1: -0.48, w0: 0.06, w1: 0.1, n: 10, col: '#f4f4f0', edge: 'rgba(200,205,210,0.8)', tip: '#ffffff' },
    },
    raven: {
      stations: [[-0.32, 0.03, 0.03, 0.03, 0.0], [-0.24, 0.1, 0.08, 0.08, 0.0], [-0.05, 0.13, 0.1, 0.115, 0.0], [0.1, 0.12, 0.1, 0.105, 0.01], [0.19, 0.085, 0.08, 0.07, 0.03], [0.27, 0.085, 0.08, 0.066, 0.035], [0.34, 0.06, 0.055, 0.05, 0.03], [0.37, 0.02, 0.02, 0.02, 0.025]],
      back: '#1e1c24', belly: '#18171c', crown: '#1a191e', streak: '#08080a', pale: '#46424e', bill: '#101012', billLen: 0.12, billR: 0.034, eye: [0.32, 0.05, 0.06],
      breast: null, gloss: true,
      tail: { x0: -0.24, x1: -0.66, w0: 0.06, w1: 0.1, n: 10, col: '#18171c', edge: 'rgba(80,78,100,0.55)', tip: '#0e0e10', wedge: true },
    },
  };
  function bird(kind) {
    const B = BIRD[kind], P = side ? { a1: 0, a2: 0, sw: 0, hs: 0, tail: 0.2, fold: true } : POSES[kind][F];
    const body = new THREE.Group(); root.add(body);
    // the body: a loft, coloured by a texture wrapped round it (back streaked, belly pale)
    const NA = 64;
    const bodyTex = tex(512, (g, w, h) => {
      // u (across) = round the body from the top, v (down) = along it, tail at the top
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { /* filled below */ }
      const back = hex(B.back), belly = hex(B.belly), crown = hex(B.crown);
      for (let x = 0; x < w; x++) { const u = x / w, side = 0.5 - 0.5 * Math.cos(u * Math.PI * 2); // 0 top, 1 belly
        const k = Math.max(0, Math.min(1, (side - 0.42) / 0.3)); const c = back.clone().lerp(belly, k * k * (3 - 2 * k));
        g.fillStyle = '#' + c.getHexString(); g.fillRect(x, 0, 1, h); }
      // the head end (v high = +x): crown cap
      const hv = (x) => (1 - (x - B.stations[0][0]) / (B.stations[B.stations.length - 1][0] - B.stations[0][0])) * h;
      g.fillStyle = '#' + crown.getHexString(); g.globalAlpha = 0.9; g.fillRect(0, 0, w * 0.18, hv(0.2)); g.fillRect(w * 0.82, 0, w * 0.18, hv(0.2)); g.globalAlpha = 1;
      // streaks on the back and the breast
      for (let i = 0; i < 420; i++) { const u = rnd(), v = rnd() * h, s = 0.5 - 0.5 * Math.cos(u * Math.PI * 2); if (s > 0.75 && kind === 'songbird' && v < hv(0.12)) continue;
        const pale = rnd() < 0.35; if (s >= 0.45 && B.breast === null) continue;
        g.strokeStyle = s < 0.45 ? (pale ? B.pale : B.streak) : (B.breast || 'rgba(110,74,48,0.7)'); g.globalAlpha = s < 0.45 ? (pale ? 0.35 : 0.6) : (kind === 'hawk' ? 0.25 : 0.5); g.lineWidth = 1.5 + rnd() * 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(u * w, v); g.lineTo(u * w + (rnd() - 0.5) * 4, v + 26 + rnd() * 30); g.stroke(); }
      g.globalAlpha = 1;
      if (kind === 'songbird') { // pale brow and dark eye line round the head
        const y0 = hv(0.34), y1 = hv(0.2); g.fillStyle = B.pale; g.fillRect(w * 0.13, y0, w * 0.05, y1 - y0); g.fillRect(w * 0.82, y0, w * 0.05, y1 - y0);
        g.fillStyle = '#2a1e16'; g.fillRect(w * 0.18, y0, w * 0.035, y1 - y0); g.fillRect(w * 0.785, y0, w * 0.035, y1 - y0);
        g.fillStyle = 'rgba(40,28,20,0.85)'; g.fillRect(w * 0.47, y0, w * 0.06, y1 - y0 + 6);
      }
      // the other species' markings: a snowy owl's spots, a goose's black neck, white chinstrap and rump band, a vulture's
      // bare red head, a snowbird's buff cheeks
      if (B.spots) for (let i = 0; i < 160; i++) { const u = rnd(), v = rnd() * h, sd = 0.5 - 0.5 * Math.cos(u * Math.PI * 2); if (sd > 0.5 || v < hv(0.3)) continue; g.fillStyle = B.streak; g.globalAlpha = 0.5 + rnd() * 0.3; g.beginPath(); g.ellipse(u * w, v, 3 + rnd() * 3, 5 + rnd() * 4, 0, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      if (B.neck) { g.fillStyle = B.neck.col; g.fillRect(0, 0, w, hv(B.neck.x)); }
      if (B.chin) { g.fillStyle = '#f3eee0'; g.fillRect(w * 0.22, hv(B.chin[1]), w * 0.56, hv(B.chin[0]) - hv(B.chin[1])); }
      if (B.rump) { g.fillStyle = '#f3eee0'; const y0 = hv(B.rump[1]), y1 = hv(B.rump[0]); g.fillRect(0, y0, w * 0.2, y1 - y0); g.fillRect(w * 0.8, y0, w * 0.2, y1 - y0); }
      if (B.head) { g.fillStyle = B.head.col; g.fillRect(0, 0, w, hv(B.head.x)); }
      if (B.cheek) { g.fillStyle = B.cheek; g.globalAlpha = 0.85; const y0 = hv(0.31), y1 = hv(0.2); g.fillRect(w * 0.16, y0, w * 0.14, y1 - y0); g.fillRect(w * 0.7, y0, w * 0.14, y1 - y0); g.globalAlpha = 1; }
    });
    const bm = mat({ map: bodyTex, roughness: B.gloss ? 0.5 : 0.9 }); if (B.gloss) bm.envMapIntensity = 0.9;
    const lb = K.loft(body, B.stations, bm, { na: NA, nx: 90, lump: 0.01 });
    { const pos = lb.mesh.geometry.attributes.position, uv = lb.mesh.geometry.attributes.uv; const xa = B.stations[0][0], xb = B.stations[B.stations.length - 1][0];
      for (let k = 0; k < pos.count; k++) uv.setXY(k, (k % (NA + 1)) / NA, (pos.getX(k) - xa) / (xb - xa)); uv.needsUpdate = true; bodyTex.flipY = true; }
    // a soft feather coat over the body so the outline isn't hard
    K.furShells(lb, bm, { n: 3, len: 0.012, comb: 0.5, scale: 10, tip: 0.15 });
    // bill and eyes
    const hx = B.stations[B.stations.length - 1][0], hy = B.stations[B.stations.length - 2][4];
    const billM = mat({ color: B.bill, roughness: 0.45 });
    if (B.curve) { // a long bill bent down along an arc
      const at = (t) => [hx - 0.015 + Math.sin(B.curve * 1.6 * t) / (B.curve * 1.6) * B.billLen, hy - (1 - Math.cos(B.curve * 1.6 * t)) / (B.curve * 1.6) * B.billLen - 0.01 * t, 0];
      for (let k = 0; k < 6; k++) K.limb(body, at(k / 6), at((k + 1) / 6), B.billR * (1 - k / 7), B.billR * (1 - (k + 1) / 7), billM);
    } else K.cone(body, [hx - 0.015, hy, 0], [1, B.hook ? -0.25 : -0.05, 0], B.billLen, B.billR, billM);
    if (B.hook) K.cone(body, [hx - 0.02, hy + 0.005, 0], [1, 0, 0], 0.025, B.billR * 1.15, mat({ color: B.cere || '#d8c060', roughness: 0.5 })); // the cere
    const eyeM = mat({ color: '#080605', roughness: 0.15, metalness: 0.1 }); eyeM.envMapIntensity = 1.2;
    for (const sg of [-1, 1]) { const s0 = lb.at(B.eye[0]); L.sphere(0.017, eyeM, B.eye[0], s0.cy + s0.h * 0.35, sg * s0.w * 0.93, { parent: body }); }
    // tail: a fan of feathers
    const T = B.tail, spread = side ? 0.25 : P.tail;
    const tf = [];
    for (let i = 0; i < T.n; i++) { const u = (i + 0.5) / T.n - 0.5, w1 = T.w1 * (0.5 + 0.5 * spread); tf.push({ base: [T.x0, u * T.w0 * 1.3], tip: [T.x1 + Math.abs(u) * (T.wedge ? 0.22 : 0.06), u * w1 * 2], w: (w1 * 2.3) / T.n * 2.6 + 0.02, round: 0.8 }); }
    tf.sort((a, b) => Math.abs(b.tip[1]) - Math.abs(a.tip[1]));
    const tailPal = () => ({ base: B.tail.col, fill: B.tail.col, tip: T.tip || (T.band ? '#3a2418' : '#3e3024'), edge: T.edge, shaft: 'rgba(250,230,200,0.4)', bars: T.bars || null });
    const tailBox = [T.x1 - 0.06, T.x0 + 0.04, -0.25, 0.25];
    const tail = featherSheet(tailBox, (g, X, Z, pass) => { paintFeathers(tf, tailPal)(g, X, Z, pass); if (T.band && pass === 'col') { /* pale tip band */ } }, (x, z) => [x, 0.02 - (x - T.x0) * (side ? 0.55 : 0.05), z], { parent: body });
    // wings
    if (P.fold) {
      // shut along the flanks: an ellipsoid wrapped in a folded-wing texture
      const W2 = WINGS[kind].col;
      const fw = tex(512, (g, w, h) => {
        g.fillStyle = W2.flight; g.fillRect(0, 0, w, h);
        const rows = [[W2.flight, W2.flightEdge, 0.0, 1.0], ...(W2.sec ? [[W2.sec, W2.secEdge || W2.tertEdge, 0.0, 0.8]] : []), [W2.tert, W2.tertEdge, 0.0, 0.62], [W2.cov, W2.gTip || W2.covEdge, 0.0, 0.36], [W2.cov, W2.covEdge, 0.0, 0.2]];
        for (const [c0, e, a, b] of rows) for (let i = 0; i < 5; i++) { const y = h * (0.15 + i * 0.16); g.fillStyle = c0; g.strokeStyle = e; g.lineWidth = 6; g.beginPath(); g.ellipse(w * (a + b) / 2, y, w * (b - a) / 2, h * 0.1, 0, 0, 7); g.fill(); g.stroke(); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 2; g.stroke(); }
      });
      for (const sg of [-1, 1]) {
        const wm = mat({ map: fw, roughness: 0.85 });
        const wl = K.seg(body, [-0.08, 0.055, sg * 0.105], kind === 'hawk' || kind === 'crow' ? 0.3 : 0.24, 0.05, 0.055, wm, { lump: 0.01, rot: [0, -sg * 0.06, side ? 0.12 : 0.05] });
      }
    } else {
      const F2 = feathers(kind), Wc = WINGS[kind].col;
      // (per wing colours, fauna_shapes WINGS: pTip the primaries' tips, pBars/sBars barring, sTipDark the secondaries' dark
      // tips, sec/secEdge secondaries unlike the primaries, gTip the greater coverts' tips: a wing bar)
      const pal = (f) => {
        if (f.kind === 'p') return { base: Wc.flight, fill: Wc.flight, tip: Wc.pTip || Wc.flight, edge: Wc.flightEdge + 'aa', bars: Wc.pBars || null };
        if (f.kind === 's') return { base: Wc.sec || Wc.flight, fill: Wc.sec || Wc.flight, edge: (Wc.secEdge || Wc.flightEdge) + 'cc', bars: Wc.sBars || null, tipDark: Wc.sTipDark || null };
        if (f.kind === 't') return { base: Wc.tert, fill: Wc.tert, edge: Wc.tertEdge };
        if (f.kind === 'g') return { base: Wc.cov, fill: Wc.cov, tip: Wc.gTip || Wc.covEdge, edge: Wc.gTip || Wc.covEdge, bars: Wc.spots || null };
        const k = rnd(); return { base: Wc.cov, fill: k < 0.5 ? Wc.cov : Wc.covEdge, edge: Wc.covEdge, bars: Wc.spots || null };
      };
      const box = [-0.5, 0.3, 0.0, 1.0];
      for (const sg of [-1, 1]) {
        const roll = (P.roll || 0) * sg;
        featherSheet(box, paintFeathers(F2, pal), (x, z) => {
          const r = fold(kind, P, x, Math.max(0, z));
          // the bank: the whole wing rolls about the body axis
          const y = r[1] * Math.cos(roll) - r[2] * Math.sin(roll), zz = r[1] * Math.sin(roll) + r[2] * Math.cos(roll);
          return [r[0], y + 0.035, sg * zz];
        }, { parent: body, mirror: sg < 0 });
      }
    }
    if (side) {
      // perched: tilt the body tail-down, stand it on two legs
      body.rotation.z = 0.32; body.position.set(0.02, 0.2, 0);
      const legM = mat({ color: kind === 'crow' ? '#1a1a1e' : kind === 'gull' ? '#be8780' : '#8a6a50', roughness: 0.6 });
      for (const sg of [-1, 1]) {
        const top = [0.04 + (sg > 0 ? 0.02 : 0), 0.13, sg * 0.04], knee = [0.0, 0.06, sg * 0.045], foot = [0.02, 0.0, sg * 0.05];
        K.limb(root, top, knee, 0.016, 0.012, legM); K.limb(root, knee, foot, 0.011, 0.009, legM);
        for (const a of [-0.5, 0, 0.5]) K.limb(root, foot, [foot[0] + 0.05 * Math.cos(a), 0.0, foot[2] + 0.05 * Math.sin(a)], 0.007, 0.004, legM);
        K.limb(root, foot, [foot[0] - 0.04, 0.0, foot[2]], 0.007, 0.004, legM);
      }
      if (kind === 'gull') { body.rotation.z = 0.12; body.position.set(0.0, 0.2, 0); }
      else if (kind === 'crow') { body.rotation.z = 0.75 + [0, 0.16, -0.16][F]; body.position.set(0.0, 0.2, 0); } // (the crow cocks its head up and down)
      else if (F === 1) { body.rotation.z = -0.1; body.position.set(0.0, 0.18, 0); } // pecking
      else if (F === 2) body.rotation.y = 0.5; // looking round
    } else {
      body.rotation.x = (P.roll || 0) * 0.6;
    }
  }

  /* ---------- the hinge-back ---------- */
  function hinge() {
    const shell = hex('#806073'), seam = '#e9ac76', shade = '#342839', hi = '#c89aa7';
    const walking = F < 6, ph = (F % 6) / 6 * Math.PI * 2;
    const gap = F === 7 ? 0.07 : F === 6 ? 0.035 : 0.025 + 0.008 * Math.sin(ph * 2);
    const body = new THREE.Group(); root.add(body); body.position.y = 0.13;
    const softM = mat({ color: shade, roughness: 0.7 });
    const bodyL = K.loft(body, [[-0.5, 0.02, 0.02, 0.02, 0], [-0.42, 0.14, 0.08, 0.06, 0], [-0.2, 0.2, 0.12, 0.08, 0], [0.05, 0.2, 0.12, 0.08, 0], [0.22, 0.15, 0.09, 0.07, 0], [0.3, 0.05, 0.05, 0.05, 0]], softM, { lump: 0.04 });
    // the seam's light along the spine
    const seamM = new THREE.MeshStandardMaterial({ color: '#c8784a', emissive: '#e9915a', emissiveIntensity: 0.55, roughness: 0.6 }); seamM.userData.glow = seam;
    K.tube(body, [[-0.42, 0.115, 0], [-0.2, 0.15, 0], [0.05, 0.15, 0], [0.22, 0.12, 0]], (t) => (0.03 + gap * 0.5) * (0.5 + 0.5 * Math.sin(Math.PI * t)), seamM, { flat: 0.3 });
    // plates: four a side, built as patches of a shell over the body, each a little proud of the one behind it
    const plateTex = tex(256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e8c0b0'); gr.addColorStop(0.06, '#b48898'); gr.addColorStop(0.3, '#806073'); gr.addColorStop(0.75, '#4e3a52'); gr.addColorStop(1, '#2c2032'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(30,16,30,0.45)'; g.lineWidth = 3; for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(0, h * k / 7); g.bezierCurveTo(w * 0.3, h * k / 7 + 6, w * 0.7, h * k / 7 + 6, w, h * k / 7); g.stroke(); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,220,230' : '30,16,30'},${0.08 + rnd() * 0.12})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
      g.strokeStyle = 'rgba(255,200,160,0.85)'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 3); g.lineTo(w, 3); g.stroke(); // the warm inner edge
      g.strokeStyle = 'rgba(20,10,20,0.8)'; g.lineWidth = 8; g.beginPath(); g.moveTo(2, 0); g.lineTo(2, h); g.moveTo(w - 2, 0); g.lineTo(w - 2, h); g.moveTo(0, h - 2); g.lineTo(w, h - 2); g.stroke();
      g.strokeStyle = 'rgba(240,200,210,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w - 10, 8); g.lineTo(w - 10, h - 10); g.stroke(); // the front rim catches light
    });
    const plateM = mat({ map: plateTex, roughness: 0.55, side: THREE.DoubleSide }); plateM.envMapIntensity = 0.4;
    const widths = [0.16, 0.21, 0.23, 0.18];
    for (let k = 0; k < 4; k++) for (const sg of [-1, 1]) {
      const xr = -0.47 + k * 0.165, len = 0.205, bend = walking ? Math.sin(ph * 2 + k) * 0.01 : 0, lift = 1.0 + k * 0.035;
      const nu = 24, nv = 18, pos = [], uv = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const v = j / nv, u = i / nu;
        // across: from the seam (v 0) down the flank (v 1); the plate narrows toward its lower edge, round-ended
        const reach = (1 - 0.45 * v * v) * (1 - 0.12 * Math.pow(Math.abs(u - 0.5) * 2, 3)), x = xr + len * (0.5 + (u - 0.5) * reach) + 0.03 * v;
        const s = bodyL.at(Math.max(-0.49, Math.min(0.29, x))), wdt = (widths[k] / 0.2) * (s.w || 0.01);
        const a = (gap / Math.max(0.05, s.w)) + v * (1.3 - 0.25 * Math.pow(Math.abs(u - 0.5) * 2, 2));                        // angle from the top
        const bulge = 1.06 + 0.13 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.25)) + bend;
        const y = s.cy + Math.cos(a) * (s.h + 0.02) * bulge * lift, z = sg * Math.sin(a) * (wdt + 0.02) * bulge * lift;
        pos.push(x, y, z); uv.push(u, v);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; sg > 0 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, plateM); m.castShadow = true; m.receiveShadow = true; body.add(m);
    }
    // head shield, eyes and feelers
    const headM = mat({ map: plateTex, roughness: 0.42 });
    K.seg(body, [0.34, 0.02, 0], 0.16, 0.1, 0.13, headM, { lump: 0.02, flat: 0.5 });
    const eyeM = new THREE.MeshStandardMaterial({ color: '#f0a850', emissive: '#f0a850', emissiveIntensity: 0.8, roughness: 0.2 }); eyeM.userData.glow = '#f0a850';
    for (const sg of [-1, 1]) L.sphere(0.028, eyeM, 0.44, 0.07, sg * 0.055, { parent: body });
    const feelM = mat({ color: shade, roughness: 0.6 });
    for (const sg of [-1, 1]) K.tube(body, [[0.47, 0.04, sg * 0.03], [0.56, 0.05, sg * 0.05], [0.6, 0.04, sg * (0.1 + (walking ? 0.012 * Math.sin(ph + sg) : 0))]], (t) => 0.008 * (1 - t * 0.6), feelM);
    // legs: three pairs, tripod gait (left 1 and 3 with right 2), jointed, with a pale knee and a hooked foot
    const legM = mat({ color: '#6a4c60', roughness: 0.45 }), legD = mat({ color: '#2c2032', roughness: 0.55 });
    for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) {
      const tri = ((k % 2 === 0) === (sg < 0)) ? 0 : Math.PI, sw = walking ? Math.sin(ph + tri) : 0, up = walking ? Math.max(0, Math.cos(ph + tri)) : 0;
      const hip = [-0.2 + k * 0.17, 0.08, sg * 0.15], knee = [hip[0] + (k - 1) * 0.1 + sw * 0.05, 0.2 + up * 0.04, sg * 0.33], foot = [knee[0] + (k - 1) * 0.07 + sw * 0.08 - 0.02, 0.0 + up * 0.06, sg * 0.45];
      K.limb(root, hip, knee, 0.03, 0.02, legD); K.limb(root, knee, foot, 0.019, 0.009, legM);
      L.sphere(0.02, mat({ color: '#a07888', roughness: 0.4 }), ...knee, { parent: root });
      K.limb(root, foot, [foot[0] + 0.035, foot[1] - 0.005, foot[2] + sg * 0.02], 0.01, 0.004, legD);
    }
  }

  /* ---------- the ash beetle (the Cinderlands) ---------- */
  // Six jointed legs, a glossy near-black pair of wing cases with the warm seam glowing between them (and through the
  // crack across the shield behind the head); the cases part a little on "open".
  function beetle() {
    const walking = F < 6, ph = (F % 6) / 6 * Math.PI * 2;
    const gap = F === 7 ? 0.05 : F === 6 ? 0.014 : 0.01 + 0.004 * Math.sin(ph * 2);
    const body = new THREE.Group(); root.add(body); body.position.y = 0.06;
    const shellTex = tex(256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8a5c44'); gr.addColorStop(0.08, '#5e4236'); gr.addColorStop(0.5, '#3e2e28'); gr.addColorStop(1, '#221a16'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // ridges along the case, and a fine pitting
      g.strokeStyle = 'rgba(150,110,90,0.22)'; g.lineWidth = 3; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(0, h * k / 6.5); g.lineTo(w, h * k / 6.5 + 4); g.stroke(); }
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '140,100,80' : '0,0,0'},${0.1 + rnd() * 0.15})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
      g.strokeStyle = 'rgba(240,138,58,0.55)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 3); g.lineTo(w, 3); g.stroke(); // the seam's warm edge
    });
    const caseM = mat({ map: shellTex, roughness: 0.28, side: THREE.DoubleSide }); caseM.envMapIntensity = 0.9;
    const darkM = mat({ color: '#2a201c', roughness: 0.35 }); darkM.envMapIntensity = 0.8;
    // the soft body under the cases, and the seam's glow along it
    K.loft(body, [[-0.57, 0.02, 0.02, 0.02, 0], [-0.48, 0.15, 0.05, 0.05, 0], [-0.2, 0.24, 0.07, 0.06, 0], [0.04, 0.2, 0.06, 0.05, 0], [0.1, 0.06, 0.04, 0.04, 0]], mat({ color: '#3a2a24', roughness: 0.7 }), { lump: 0.02 });
    const seamM = new THREE.MeshStandardMaterial({ color: '#a8400e', emissive: '#ff7a20', emissiveIntensity: 0.75, roughness: 0.6 }); seamM.userData.glow = '#f08a3a';
    K.tube(body, [[-0.5, 0.07, 0], [-0.3, 0.1, 0], [-0.1, 0.105, 0], [0.04, 0.09, 0]], (t) => (0.016 + gap * 0.6) * (0.4 + 0.6 * Math.sin(Math.PI * t)), seamM, { flat: 0.3 });
    // the wing cases: one domed half a side, from the shield back to the tail, an ellipse in plan
    const x0 = -0.56, x1 = 0.1, cx = (x0 + x1) / 2, hx = (x1 - x0) / 2;
    for (const sg of [-1, 1]) {
      const nu = 30, nv = 18, pos = [], uv = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, x = x0 + (x1 - x0) * u, q = Math.max(0, 1 - Math.pow((x - cx) / hx, 2));
        const wd = 0.28 * Math.pow(q, 0.42) + 0.004, ht = 0.13 * Math.pow(q, 0.5) + 0.004;
        const a = Math.min(1.2, gap / Math.max(0.03, wd)) + v * (1.62 - Math.min(1.2, gap / Math.max(0.03, wd)));
        pos.push(x, 0.02 + Math.cos(a) * ht, sg * Math.sin(a) * wd); uv.push(u, v);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; sg > 0 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, caseM); m.castShadow = true; m.receiveShadow = true; body.add(m);
    }
    // the shield behind the head, with its glowing crack across, then the head, mandibles and eyes
    K.seg(body, [0.19, 0.03, 0], 0.1, 0.075, 0.16, darkM, { lump: 0.02, flat: 0.5 });
    K.tube(body, [[0.24, 0.085, -0.09], [0.255, 0.1, 0], [0.24, 0.085, 0.09]], () => 0.009, seamM, { flat: 0.3 });
    K.seg(body, [0.33, 0.02, 0], 0.075, 0.05, 0.095, darkM, { lump: 0.02, flat: 0.4 });
    const eyeM = mat({ color: '#0a0606', roughness: 0.1, metalness: 0.1 }); eyeM.envMapIntensity = 1.3;
    for (const sg of [-1, 1]) {
      L.sphere(0.025, eyeM, 0.36, 0.045, sg * 0.075, { parent: body });
      K.limb(body, [0.39, 0.015, sg * 0.04], [0.45, 0.012, sg * 0.015], 0.016, 0.006, darkM);
      // feelers: segmented, curling out ahead
      const curl = walking ? 0.03 * Math.sin(ph + sg) : 0;
      K.tube(body, [[0.38, 0.04, sg * 0.06], [0.5, 0.06, sg * 0.12], [0.6, 0.05, sg * (0.16 + curl)], [0.65, 0.04, sg * (0.13 + curl)]], (t) => 0.011 * (1 - t * 0.5), mat({ color: '#6a4434', roughness: 0.5 }));
    }
    // legs: three pairs off the thorax, tripod gait, a pale joint and a hooked foot
    const legM = mat({ color: '#51403b', roughness: 0.4 }), legD = mat({ color: '#241a16', roughness: 0.45 });
    for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) {
      const tri = ((k % 2 === 0) === (sg < 0)) ? 0 : Math.PI, sw = walking ? Math.sin(ph + tri) : 0, up = walking ? Math.max(0, Math.cos(ph + tri)) : 0;
      const hip = [-0.1 + k * 0.13, 0.04, sg * 0.1], knee = [hip[0] + (k - 1) * 0.14 + sw * 0.05, 0.13 + up * 0.03, sg * 0.25], foot = [knee[0] + (k - 1) * 0.12 + sw * 0.07 - 0.02, 0.0 + up * 0.04, sg * 0.34];
      K.limb(root, hip, knee, 0.024, 0.017, legD); K.limb(root, knee, foot, 0.015, 0.007, legM);
      L.sphere(0.016, mat({ color: '#8d5740', roughness: 0.4 }), ...knee, { parent: root });
      K.limb(root, foot, [foot[0] + 0.03 * (k - 1 || 1), foot[1] - 0.004, foot[2] + sg * 0.02], 0.008, 0.003, legD);
    }
  }

  if (C === 'heron') heron(POSE, F, { L, THREE, K, root, mat, featherSheet, paintFeathers });
  else if (KIN) kin(C, POSE, F, { L, THREE, K, root, mat, tex, hex });
  else if (C === 'hinge') hinge(); else if (C === 'beetle') beetle(); else bird(C);

  /* ---------- option C: cel shading in three bands ---------- */
  if (INK) {
    const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 195, 195, 195, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material, t = new THREE.MeshToonMaterial({ color: m.color, map: m.map, gradientMap: ramp, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, alphaMap: m.alphaMap });
      if (m.userData) t.userData = m.userData; o.material = t;
    });
    L.getScene().traverse((o) => { if (o.isHemisphereLight) o.intensity *= 2.4; if (o.isDirectionalLight && o.castShadow) o.intensity *= 1.15; });
  }
}

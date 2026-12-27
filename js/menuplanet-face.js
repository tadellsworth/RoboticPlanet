'use strict';
/*
 * Terrafall — Ithaca I and its Ring as the main menu's planet shows them (js/menuplanet.js draws the rest). Looks only.
 *
 * It is the planet behind the space maps (tools/ringsky/ringsky.py), turning: the same ground, art/globe/ithaca-2048.webp (the
 * 4096 one where the planet is large: MFACE.hdAt), seen from the same side with the north pole leaning toward you
 * (MFACE.lat, roll), and the same light: worked out in linear light, warm where the day ends, blue air thickening toward the
 * limb and a thin edge of it round the planet, the Ring's shadow on the ground, the sun's glint on the sea, clouds
 * (art/globe/ithaca-clouds-2048.webp) thinner over land, the towns (ithaca-night.webp) on the night side. The numbers are
 * ringsky.py's own (planet_picture, ring_profile, ring_light): change them together.
 *
 * Drawn two ways that look alike, at the canvas's own pixels, one to one:
 *   on the graphics card (mpfGl, one fragment shader), at up to two pixels a css px;
 *   without one, too slow, or on a page opened from a file (its pictures can't go to it): per pixel (mpfShade). What holds still
 *   (where each pixel lies, its light and air) is made once a size (mpfPrep), so a frame only looks up the ground, the
 *   clouds and the towns. At most MFACE.res pixels across there, drawn up beyond that.
 * The Ring holds still too: two pictures, the half behind the planet and the half before it, made once a size (mpfRing).
 */

const MFACE = {
  lat: 26, roll: 7.9,     // the view, as the space maps' (`view` in art/ring/ring-art.js): the latitude in the middle, the north pole leaning right (degrees)
  lon: -98,               // the longitude in the middle as the menu opens (MPL.t = MPLANET.t0)
  open: 0.22,             // how far the Ring opens (its slant: MPLANET.tilt); with the view above it stands 28 degrees from the equator
  hdAt: 660,              // device px across the planet from which the 4096 picture is fetched instead of the 2048 one (graphics card only)
  res: 600, resSaver: 300, // the most pixels across it is shaded at without a graphics card, and on Graphics Saver
  halo: 1.075,            // the picture's reach, in the planet's radii: room for the air at its edge
  expo: 1, air: 0.1,      // how bright it is taken, how thick its air
  landCloud: 0.5,         // the clouds over land this much thinner, so the regions read (as on the Contingency globe)
  cloudAt: 0.42,          // the clouds' place over the ground as the menu opens (turns)
  towns: 1.5, ring: 0.72, // the towns' light, the Ring's
  slowMs: 50, slowChecks: 3, // if the first draws on the graphics card (timed) take longer than this on average, per pixel from then on
  soft: false,            // (true: keep WebGL even on a software renderer; for tests and pictures)
};
const MPF = { gl: null, S: null, C: null, N: null, ground: '', asked: {}, pic: null, box: null, ringAt: null, ring: null, prof: null, tab: null, timed: [] };

const mpfStep = (a, b, x) => smoothstep01(clamp((x - a) / (b - a), 0, 1));

/** The view: the picture's right, down and toward you in the planet's own axes (x toward the longitude in the middle, z north). */
const MPF_VIEW = (() => {
  const la = MFACE.lat * Math.PI / 180, ro = MFACE.roll * Math.PI / 180, c = Math.cos(ro), s = Math.sin(ro), cl = Math.cos(la), sl = Math.sin(la);
  return { right: [-s * sl, c, s * cl], down: [c * sl, s, -c * cl], to: [cl, 0, sl] };
})();

/** Which way the Ring's plane faces: the picture's right, down, toward you. */
function mpfRingNormal() { const e = Math.asin(MFACE.open); return [-Math.cos(e) * Math.sin(MPLANET.tilt), Math.cos(e) * Math.cos(MPLANET.tilt), -Math.sin(e)]; }

/* ------------------------------------------------------------------ the Ring */

const MPF_RHO = [1.3, 2.16]; // the Ring's profile runs from here to here (planet radii)

/** The Ring from its inner edge to its outer one, [how thick, r, g, b] by radius, and softer copies each half as long: nine
 * bands, ringlets of every width in them, three clean gaps, gray grit in the thin parts and coral dust in the thick. */
function mpfProfile() {
  if (MPF.prof) return MPF.prof;
  const N = 2048, a = new Float32Array(N * 4);
  const bands = [[1.4, 0.035, 0.18], [1.47, 0.05, 0.32], [1.56, 0.035, 0.22], [1.635, 0.05, 0.55], [1.7, 0.04, 0.42], [1.81, 0.035, 0.75], [1.865, 0.02, 0.5], [1.93, 0.05, 0.26], [2.02, 0.03, 0.09]];
  const lines = (rho, f, n) => { const x = rho * f, i = Math.floor(x), v = (k) => (hash2(k, f, 77) + hash2(k, f, 78) + hash2(k, f, 79) - 1.5) * 2 * n; return v(i) + (v(i + 1) - v(i)) * (x - i); };
  for (let i = 0; i < N; i++) {
    const rho = MPF_RHO[0] + (MPF_RHO[1] - MPF_RHO[0]) * i / (N - 1);
    let t = 0, fine = 0, hue = 0;
    for (const [r, w, d] of bands) t += d * Math.exp(-(((rho - r) / w) ** 2));
    for (const f of [22, 41, 77, 140, 260, 430]) fine += lines(rho, f, 0.17 * (30 / f) ** 0.18);
    for (const f of [13, 37, 90]) hue += lines(rho, f, 0.6);
    t *= 0.7 * Math.exp(1.15 * fine);
    for (const [p, q, k] of [[1.735, 1.765, 0.1], [1.892, 1.899, 0.2], [1.515, 1.521, 0.35]]) t *= 1 - (1 - k) * mpfStep(p - 0.004, p, rho) * (1 - mpfStep(q, q + 0.004, rho));
    t *= mpfStep(1.345, 1.385, rho) * (1 - mpfStep(2.05, 2.1, rho));
    const k = clamp((rho - 1.35) / 0.7, 0, 1), l = 1 + 0.05 * hue;
    a[i * 4] = t;
    a[i * 4 + 1] = (0.8 + 0.185 * k) * l * (1 + 0.035 * hue); a[i * 4 + 2] = (0.665 + 0.135 * k) * l; a[i * 4 + 3] = (0.565 + 0.07 * k) * l * (1 - 0.042 * hue);
  }
  const out = [a];
  while (out.length < 7) { const p = out[out.length - 1], b = new Float32Array(p.length / 2); for (let i = 0; i < b.length; i += 4) for (let c = 0; c < 4; c++) b[i + c] = (p[i * 2 + c] + p[i * 2 + 4 + c]) / 2; out.push(b); }
  return (MPF.prof = out);
}
/** The Ring at radius rho where a sample covers `wide` of it (so its ringlets never sparkle), into q: [how thick, r, g, b]. */
function mpfRingAt(rho, wide, q) {
  const P = mpfProfile(), span = MPF_RHO[1] - MPF_RHO[0], f = (rho - MPF_RHO[0]) / span;
  if (f <= 0 || f >= 1) { q[0] = 0; return q; }
  const l = Math.min(P.length - 1, Math.max(0, Math.round(Math.log2(Math.max(1, wide / span * 2048))))), a = P[l], n = a.length / 4, x = clamp(f * n - 0.5, 0, n - 1.001), i = x | 0, u = x - i, o = i * 4;
  for (let c = 0; c < 4; c++) q[c] = a[o + c] + (a[o + 4 + c] - a[o + c]) * u;
  return q;
}

/** The Ring round a planet R device px in radius, lit from L: { back, front, w, h }, its halves behind and before the planet,
 * each a picture w x h with the planet's middle in its own. Made once for a size. */
function mpfRing(R, L) {
  const key = R + ':' + L.join();
  if (MPF.ring && MPF.ring.key === key) return MPF.ring;
  const w = Math.ceil(R * 2.12) * 2, h = Math.ceil(R * 0.83) * 2, [nx, ny, nz] = mpfRingNormal(), ct = Math.cos(MPLANET.tilt), st = Math.sin(MPLANET.tilt), g = 1 / 2.2;
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); return { c, x, d: x.createImageData(w, h) }; };
  const back = make(), front = make(), q = [0, 0, 0, 0], c = [0, 0, 0], ln = nx * L[0] + ny * L[1] + nz * L[2];
  // (lit on the face toward you, or from behind: then only its thin parts shine)
  const lit = (Math.sign(ln) === Math.sign(nz) ? 1 : 0.45) * (mpfStep(-0.05, 0.45, Math.abs(ln)) * 0.45 + 0.55), lo2 = MPF_RHO[0] ** 2, hi2 = MPF_RHO[1] ** 2;
  // (mixed in linear light over the dark sky and over bright ground, turned into the one color and alpha that give the same in screen color)
  const p1 = 0.14, p2 = 0.004, s1 = p1 ** g, s2 = p2 ** g;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5 - w / 2) / R, y = (j + 0.5 - h / 2) / R, z = -(nx * x + ny * y) / nz, r2 = x * x + y * y + z * z;
    if (r2 < lo2 || r2 > hi2) continue;
    const rho = Math.sqrt(r2);
    mpfRingAt(rho, Math.hypot(x - z * nx / nz, y - z * ny / nz) / rho / R, q);
    if (q[0] < 0.002) continue;
    const a = 1 - Math.exp(-q[0] / Math.max(Math.abs(nz), 0.04)), th = Math.atan2(z, x * ct + y * st), clump = 1 + 0.05 * Math.sin(th * 3 + rho * 5) + 0.03 * Math.sin(th * 7 - rho * 8);
    const b = x * L[0] + y * L[1] + z * L[2], sh = b < 0 ? 1 - mpfStep(0.965, 1.035, Math.sqrt(Math.max(0, r2 - b * b))) : 0; // (the planet's shadow on it)
    const k = (a * lit + 4.2 * q[0] / 0.7 * Math.exp(-q[0] * 2.6) * (1 - lit) * 0.55) * clump * (1 - 0.94 * sh) * 0.92 * MFACE.ring, cover = a * 0.92;
    let al = 0;
    for (let m = 0; m < 3; m++) { const v = q[m + 1] * k, o = 1 - ((v + (1 - cover) * p1) ** g - (c[m] = (v + (1 - cover) * p2) ** g)) / (s1 - s2); al += o / 3; }
    al = clamp(al, 0.004, 1);
    const d = (z > 0 ? front : back).d.data, o = (j * w + i) * 4;
    for (let m = 0; m < 3; m++) d[o + m] = 255 * clamp((c[m] - (1 - al) * s2) / al, 0, 1);
    d[o + 3] = 255 * al;
  }
  for (const p of [back, front]) p.x.putImageData(p.d, 0, 0);
  return (MPF.ring = { key, back: back.c, front: front.c, w, h });
}

/* ------------------------------------------------------------------ the planet's light, the same both ways */

// (r, g, b: how much of the sunlight a length of air takes; what light the night side has from the Ring; the air's own light by day, where the day ends, and everywhere)
const MPF_SUN = { ray: [0.02, 0.052, 0.115], dark: [0.0075, 0.01, 0.0175], cold: [0.105, 0.205, 0.395], warm: [0.24, 0.155, 0.12], thin: [0.00175, 0.0028, 0.0049] }, MPF_Q = [0, 0, 0, 0];
/** What the light and the air make of a spot whose normal is (x, y, z), into o: [what to multiply the ground's color by (r, g, b),
 * what the air adds (r, g, b), a cloud's light over the ground's, the towns' light (or, by day, less than 0: the glint on the sea)]. */
function mpfLight(x, y, z, L, n, ln, o) {
  const mu = x * L[0] + y * L[1] + z * L[2], up = Math.max(mu, 0), E = MFACE.expo;
  const t = -(x * n[0] + y * n[1] + z * n[2]) / ln; // (the Ring's shadow: where the way to Corvane crosses its plane)
  const rsh = t > 0 ? Math.exp(-mpfRingAt(Math.hypot(x + t * L[0], y + t * L[1], z + t * L[2]), 0.01, MPF_Q)[0]) : 1;
  const way = 1 / (up + 0.12) - 1 / 1.12, lam = clamp((mu + 0.045) / 1.045, 0, 1) * rsh * E, dark = 1 - mpfStep(-0.1, 0.06, mu);
  const hz = 1 - Math.exp(-(Math.min(1 / Math.max(z, 0.045), 14) - 1) * MFACE.air), al = mpfStep(-0.17, 0.32, mu), w = Math.exp(-(((mu + 0.02) / 0.085) ** 2)) * 0.55, keep = 1 - 0.8 * hz;
  for (let k = 0; k < 3; k++) {
    o[k] = lam * Math.exp(-way * MPF_SUN.ray[k]) * keep + dark * MPF_SUN.dark[k];
    o[k + 3] = hz * al * (0.62 + 0.76 * E) * (MPF_SUN.cold[k] * (1 - w) + MPF_SUN.warm[k] * w) + al * MPF_SUN.thin[k];
  }
  o[6] = Math.min(4, (clamp((mu + 0.07) / 1.07, 0, 1) ** 0.85 * rsh * 0.92 * E * Math.exp(-way * MPF_SUN.ray[0]) * keep + dark * 0.0022) / o[0]);
  const wet = clamp((mu + z) / Math.sqrt(2 + 2 * L[2]), 0, 1); // (halfway between Corvane and you)
  o[7] = mu > 0.05 ? -(0.55 * wet ** 420 + 0.12 * wet ** 60) * mpfStep(0.02, 0.2, mu) * rsh * 0.35 * E : clamp(-mu * 9 + 0.15, 0, 1) * mpfStep(0.02, 0.3, z) * MFACE.towns;
  return o;
}
/** The air past the planet's edge, d radii from its middle, `side` how far round toward Corvane: how much light. */
const mpfHalo = (d, side) => (Math.exp(-Math.min((d - 1) / 0.0062, 50)) * 0.36 + Math.exp(-Math.min((d - 1) / 0.022, 50)) * 0.05) * clamp(side, 0, 1) ** 1.2;
const MPF_AIR = [0.3, 0.51, 0.9];

/* ------------------------------------------------------------------ the pictures */

/** Fetch what the planet needs at `across` device px, once each: the ground (one of the two), the clouds and the towns. The
 * small atlas (js/menuplanet.js: mplAtlas) shows till they come, and stays if they can't be had. In the one-file build they
 * come from the bundles beside the page (cglFetch in js/contingency-draw.js), the clouds from the page itself. */
function mpfPictures(across) {
  const ask = (k) => { if (MPF.asked[k]) return; MPF.asked[k] = true; cglFetch(k, (img) => { if (img) mpfPut(k, img); else if (k === 'hd') ask('sd'); }); };
  if (MPF.gl && across >= MFACE.hdAt && MPF.gl.max >= 4096) ask('hd'); else if (!MPF.asked.hd) ask('sd');
  ask('night');
  if (!MPF.asked.clouds) {
    MPF.asked.clouds = true;
    const img = new Image();
    img.onload = () => mpfPut('clouds', img);
    img.src = window.ITHACA_CLOUDS || 'art/globe/ithaca-clouds-2048.webp';
  }
}
/** A picture has come (atlas, sd, hd, night, clouds): to the graphics card, or read into the maps the per-pixel way looks up. */
function mpfPut(k, img) {
  const G = MPF.gl;
  if (k === 'atlas' && MPF.ground) return; // (the sharp one came first)
  if (!G) { mpfRead(k, img); return; }
  // (unpacked off the page's own time where the browser can)
  const go = (pic) => { if (MPF.gl !== G) { mpfRead(k, img); return; } try { mpfUpload(G, k, pic); } catch (e) { mpfFail(); mpfRead(k, img); } };
  if (k !== 'atlas' && typeof createImageBitmap === 'function') createImageBitmap(img, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(go, () => go(img)); else go(img);
}

/* ------------------------------------------------------------------ on the graphics card */

const MPF_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex, uCloud, uNight, uRing;
uniform vec4 uAt;                 // the planet's middle and radius (px, y down), the canvas's height
uniform vec3 uRight, uDown, uTo;  // the picture's right, down and toward you, in the planet's own axes
uniform vec2 uTurn;               // the ground's and the clouds' turn
uniform vec3 uL, uN;              // toward Corvane; the Ring's normal
uniform vec4 uK;                  // expo, air, how much thinner the clouds over land, the towns' light
uniform float uSmall;             // the small atlas: its alpha isn't the land
out vec4 o;
void main() {
  vec2 q = (vec2(gl_FragCoord.x, uAt.w - gl_FragCoord.y) - uAt.xy) / uAt.z;
  float d = length(q), ha = 0.0;
  vec3 ho = vec3(0.0);
  if (d > 1.0 - 1.0 / uAt.z) {
    float s = clamp(dot(q, uL.xy) / max(d, 1e-3) / length(uL.xy), 0.0, 1.0), e = max(d - 1.0, 0.0);
    float h = (exp(-min(e / 0.0062, 50.0)) * 0.36 + exp(-min(e / 0.022, 50.0)) * 0.05) * pow(s, 1.2);
    ha = clamp(h * 1.25, 0.0, 1.0);
    ho = pow(vec3(0.3, 0.51, 0.9) * min(h, 0.8) / max(ha, 1e-4), vec3(1.0 / 2.2));
  }
  o = vec4(ho * ha, ha);
  float cover = clamp((1.0 - d) * uAt.z + 0.5, 0.0, 1.0);
  if (cover <= 0.0) return;
  if (d > 0.9995) q *= 0.9995 / d;
  vec3 P = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q)))), p = P.x * uRight + P.y * uDown + P.z * uTo;
  float lon = atan(p.y, p.x) / 6.2831853;
  vec2 st = vec2(lon + uTurn.x, 0.5 - asin(clamp(p.z, -1.0, 1.0)) / 3.14159265), dx = dFdx(st), dy = dFdy(st);
  dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
  vec2 cs = vec2(lon + uTurn.y, st.y);
  vec4 a = textureGrad(uTex, st, dx, dy);
  float land = uSmall > 0.5 ? 1.0 : clamp((a.a * 255.0 - 224.0) / 31.0, 0.0, 1.0), thin = 1.0 - uK.z * land;
  float k = textureGrad(uCloud, cs, dx, dy).r, kw = textureGrad(uCloud, cs - vec2(0.003, 0.0), dx, dy).r;
  float own = clamp(0.94 + 0.7 * (k - kw), 0.55, 1.15);
  k *= thin; kw *= thin;
  float mu = dot(P, uL), up = max(mu, 0.0), t = -dot(P, uN) / dot(uL, uN), E = uK.x;
  float rsh = t > 0.0 ? texture(uRing, vec2((length(P + t * uL) - 1.3) / 0.86, 0.5)).r : 1.0;
  vec3 ray = exp(-(1.0 / (up + 0.12) - 1.0 / 1.12) * vec3(0.02, 0.052, 0.115));
  float lam = clamp((mu + 0.045) / 1.045, 0.0, 1.0) * rsh * E, dark = 1.0 - smoothstep(-0.1, 0.06, mu);
  float hz = 1.0 - exp(-(min(1.0 / max(P.z, 0.045), 14.0) - 1.0) * uK.y), al = smoothstep(-0.17, 0.32, mu), keep = 1.0 - 0.8 * hz;
  float wm = (mu + 0.02) / 0.085, w = exp(-wm * wm) * 0.55;
  vec3 c = pow(a.rgb, vec3(2.2)) * (1.0 - 0.94 * k) * (1.0 - 0.55 * kw * (1.0 - k));
  vec3 f = c * (lam * ray * keep + dark * vec3(0.0075, 0.01, 0.0175));
  f += k * 0.94 * own * (pow(clamp((mu + 0.07) / 1.07, 0.0, 1.0), 0.85) * rsh * 0.92 * E * keep * ray * vec3(0.97, 0.985, 1.0) + dark * vec3(0.0016, 0.0021, 0.0033));
  f += hz * al * (0.62 + 0.76 * E) * mix(vec3(0.105, 0.205, 0.395), vec3(0.24, 0.155, 0.12), w) + al * vec3(0.00175, 0.0028, 0.0049);
  float wet = clamp(dot(P, normalize(uL + vec3(0.0, 0.0, 1.0))), 0.0, 1.0);
  f += (0.55 * pow(wet, 420.0) + 0.12 * pow(wet, 60.0)) * (1.0 - land) * (1.0 - k) * smoothstep(0.02, 0.2, mu) * rsh * 0.35 * E * vec3(1.0, 0.93, 0.8);
  float town = textureGrad(uNight, st, dx, dy).r;
  f += town * town * uK.w * clamp(-mu * 9.0 + 0.15, 0.0, 1.0) * smoothstep(0.02, 0.3, P.z) * (1.0 - 0.8 * k) * vec3(1.0, 0.56, 0.24);
  f = pow(clamp(f, 0.0, 1.0), vec3(1.0 / 2.2));
  o = mix(o, vec4(f, 1.0), cover);
}`;

/** Is this WebGL a program's and not a graphics card's (SwiftShader, llvmpipe...)? Then drawing per pixel is quicker. */
function glSoftware(gl) {
  let who = '';
  try { const d = gl.getExtension('WEBGL_debug_renderer_info'); who = String(gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch (e) { who = ''; }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(who) ? who : '';
}

/** Set up WebGL on a canvas of the planet's own (MPF.gl), or leave it null: then per pixel. */
function mpfGl() {
  const c = document.createElement('canvas');
  let gl = null;
  try { gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
  if (!gl || (!MFACE.soft && glSoftware(gl))) return;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 aP; void main() { gl_Position = vec4(aP, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, MPF_FS]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('menu planet shader:', gl.getShaderInfoLog(s)); return; }
    gl.attachShader(prog, s);
  }
  gl.bindAttribLocation(prog, 0, 'aP'); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {}, V = MPF_VIEW, aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  for (const n of ['uTex', 'uCloud', 'uNight', 'uRing', 'uAt', 'uRight', 'uDown', 'uTo', 'uTurn', 'uL', 'uN', 'uK', 'uSmall']) U[n] = gl.getUniformLocation(prog, n);
  ['uTex', 'uCloud', 'uNight', 'uRing'].forEach((n, i) => gl.uniform1i(U[n], i));
  gl.uniform3fv(U.uRight, V.right); gl.uniform3fv(U.uDown, V.down); gl.uniform3fv(U.uTo, V.to); gl.uniform3fv(U.uN, mpfRingNormal());
  gl.uniform4f(U.uK, MFACE.expo, MFACE.air, MFACE.landCloud, MFACE.towns);
  MPF.gl = { gl, c, U, aniso, tex: [], max: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
  // (a blank texel for each picture till it comes, and how much of the light the Ring lets through, by radius)
  const line = new Uint8Array(1024), q = [0, 0, 0, 0];
  for (let i = 0; i < 256; i++) line.fill(255 * Math.exp(-mpfRingAt(MPF_RHO[0] + 0.86 * (i + 0.5) / 256, 0.01, q)[0]), i * 4, i * 4 + 4);
  [[[20, 50, 90, 224], 1], [[0, 0, 0, 255], 1], [[0, 0, 0, 255], 1], [line, 256]].forEach(([px, w], i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, MPF.gl.tex[i] = gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  });
  c.addEventListener('webglcontextlost', () => mpfFail());
}
/** No more WebGL: per pixel from now on, from the pictures again (they are in the browser's store). */
function mpfFail() {
  if (!MPF.gl) return;
  MPF.gl = null; MPF.asked = {}; MPF.ground = '';
  MPL.w = 0; // (mplResize sizes it all again)
}
function mpfUpload(G, k, pic) {
  const { gl } = G, unit = { clouds: 1, night: 2 }[k] || 0, t = gl.createTexture();
  if (!unit && (k === 'atlas' ? MPF.ground : MPF.ground === 'hd')) return;
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(G.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.deleteTexture(G.tex[unit]); G.tex[unit] = t;
  if (!unit) { MPF.ground = k; gl.uniform1f(G.U.uSmall, k === 'atlas' ? 1 : 0); }
}
/** Draw the planet now. False if the graphics card proved too slow (then per pixel). */
function mpfDrawGl(st, turn, cloud) {
  const { gl, c, U } = MPF.gl, B = MPF.box;
  if (c.width !== B.n) { c.width = c.height = B.n; }
  gl.viewport(0, 0, B.n, B.n);
  gl.uniform4f(U.uAt, B.cx, B.cy, B.R, B.n); gl.uniform2f(U.uTurn, turn, cloud); gl.uniform3fv(U.uL, st.L);
  const timed = !MFACE.soft && MPF.ground && MPF.timed.length < MFACE.slowChecks, t0 = timed ? performance.now() : 0;
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (timed) { // (waiting for it once, the first few times)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    MPF.timed.push(performance.now() - t0);
    if (MPF.timed.length === MFACE.slowChecks && MPF.timed.reduce((a, b) => a + b, 0) / MFACE.slowChecks > MFACE.slowMs) { mpfFail(); return false; }
  }
  return true;
}

/* ------------------------------------------------------------------ per pixel */

const MPF_W = 2048, MPF_LEVELS = 4; // the maps the per-pixel way looks up: this wide, half as high, and halved again three times (for the limb)

/** Read a picture into its map: the ground (S: r, g, b and the land, a word each), the clouds (C) or the towns (N), every size of it one after another. */
function mpfRead(k, img) {
  const W = MPF_W, H = W / 2, c = document.createElement('canvas');
  c.width = W; c.height = H;
  let d;
  try { const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H); d = g.getImageData(0, 0, W, H); } catch (e) { return; } // (a page opened from a file: what there is stays)
  const word = k !== 'clouds' && k !== 'night', size = W * H * (1 - 0.25 ** MPF_LEVELS) / 0.75;
  let a;
  if (word) {
    a = new Uint32Array(size); a.set(new Uint32Array(d.data.buffer));
    for (let t = 0; t < W * H; t++) { const l = a[t] >>> 24; a[t] = (a[t] & 0xffffff | (k === 'sd' ? clamp((l - 224) * 8.3, 0, 255) : 255) << 24) >>> 0; }
  } else { a = new Uint8Array(size); for (let t = 0; t < W * H; t++) a[t] = d.data[t * 4]; }
  for (let l = 1, w = W, s = 0, o = W * H; l < MPF_LEVELS; l++, w >>= 1) {
    for (let j = 0; j < w / 2; j += 2) for (let i = 0; i < w; i += 2) {
      const t = s + j * w + i, A = a[t], B = a[t + 1], C = a[t + w], D = a[t + w + 1], M = 0xff00ff;
      a[o++] = word ? (((A & M) + (B & M) + (C & M) + (D & M)) >>> 2 & M) | (((A >>> 8 & M) + (B >>> 8 & M) + (C >>> 8 & M) + (D >>> 8 & M)) >>> 2 & M) << 8 : (A + B + C + D) >> 2;
    }
    s += w * w / 2;
  }
  if (word) { MPF.S = a; MPF.ground = k; } else MPF[k === 'clouds' ? 'C' : 'N'] = a;
}

/** What holds still, once for a size: for each pixel of the disc its place on the maps and its light (mpfLight), and the air
 * round the edge, drawn straight into the picture. */
function mpfPrep(L) {
  const { n, cx, cy, R } = MPF.box, key = [n, cx, cy, R, L].join();
  if (MPF.tab && MPF.tab.key === key) return MPF.tab;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d'), img = ctx.createImageData(n, n), px = new Uint32Array(img.data.buffer), V = MPF_VIEW, nn = mpfRingNormal(), ln = nn[0] * L[0] + nn[1] * L[1] + nn[2] * L[2], ll = Math.hypot(L[0], L[1]);
  const max = Math.ceil(Math.PI * (R + 1.5) ** 2) + n, T = { key, c, ctx, img, px, first: new Int32Array(n + 1), at: new Int32Array(n), lon: new Uint32Array(max), row: new Int32Array(max), lev: new Uint8Array(max), fy: new Uint8Array(max), alpha: new Uint8Array(max), light: new Float32Array(max * 8) };
  const base = [], o = new Float32Array(8), M32 = 4294967296;
  for (let l = 0, w = MPF_W, s = 0; l < MPF_LEVELS; l++, w >>= 1) { base.push(s); s += w * w / 2; }
  let i = 0;
  for (let j = 0; j < n; j++) {
    T.first[j] = i; T.at[j] = 0;
    for (let x0 = 0; x0 < n; x0++) {
      let x = (x0 + 0.5 - cx) / R, y = (j + 0.5 - cy) / R;
      const d = Math.hypot(x, y), cover = clamp((1 - d) * R + 0.5, 0, 1);
      if (d > MFACE.halo) continue;
      const h = d > 1 - 1 / R ? mpfHalo(Math.max(d, 1), (x * L[0] + y * L[1]) / d / ll) : 0, ha = clamp(h * 1.25, 0, 1);
      if (cover <= 0) { px[j * n + x0] = ha > 0.004 ? (MPF_AIR.reduce((w, v, k) => w | Math.round(255 * (v * h / ha) ** (1 / 2.2)) << (k * 8), 0) | Math.round(ha * 255) << 24) >>> 0 : 0; continue; }
      if (i === T.first[j]) T.at[j] = x0;
      if (d > 0.9995) { x *= 0.9995 / d; y *= 0.9995 / d; }
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), p0 = x * V.right[0] + y * V.down[0] + z * V.to[0], p1 = x * V.right[1] + y * V.down[1], p2 = x * V.right[2] + y * V.down[2] + z * V.to[2], lat = Math.asin(clamp(p2, -1, 1));
      // (how many of the map's cells a pixel covers there, the wider way halfway: from which of its sizes to read)
      const l = clamp(Math.round(Math.log2(MPF_W / (Math.PI * 2) / R / Math.sqrt(Math.max(z, 0.02) * Math.max(Math.cos(lat), 0.02))) - 0.1), 0, MPF_LEVELS - 1), w = MPF_W >> l, v = clamp((0.5 - lat / Math.PI) * w / 2 - 0.5, 0, w / 2 - 1.01);
      T.lev[i] = l; T.row[i] = base[l] + (v | 0) * w; T.fy[i] = (v % 1) * 16;
      T.lon[i] = ((Math.atan2(p1, p0) / (Math.PI * 2) - 0.5 / w) % 1 + 1) % 1 * M32;
      T.alpha[i] = 255 * (cover + (1 - cover) * ha);
      T.light.set(mpfLight(x, y, z, L, nn, ln, o), i * 8);
      i++;
    }
  }
  T.first[n] = i;
  return (MPF.tab = T);
}

// ...from a map's color (0..255) to linear light, and back (by 1/16384 up to 4)
const MPF_LIN = new Float32Array(256).map((_, i) => (i / 255) ** 2.2);
let _mpfOut = null;

/** The planet per pixel: the ground between the four cells round its spot, the clouds and their shadow, the light. */
function mpfShade(st, turn, cloud) {
  const T = mpfPrep(st.L), { px, first, at, lon, row, lev, fy, alpha, light: Q } = T, n = MPF.box.n, S = MPF.S, C = MPF.C, N = MPF.N, LIN = MPF_LIN, M = 0xff00ff;
  const OUT = _mpfOut || (_mpfOut = new Uint8Array(65536).map((_, i) => 255 * Math.min(1, i / 16384) ** (1 / 2.2) + 0.5));
  const tu = (turn - Math.floor(turn)) * 4294967296 >>> 0, cu = (cloud - Math.floor(cloud)) * 4294967296 >>> 0, thin = MFACE.landCloud / 255;
  for (let j = 0; j < n; j++) {
    for (let i = first[j], e = first[j + 1], k = j * n + at[j]; i < e; i++, k++) {
      const l = lev[i], s = 21 + l, m = (MPF_W >> l) - 1, b = row[i], U = lon[i] + tu >>> 0, x = U >>> s, f = U >>> s - 4 & 15, h = 16 - f, x1 = x + 1 & m, v = fy[i], w = 16 - v;
      const A = S[b + x], B = S[b + x1], D = S[b + m + 1 + x], E = S[b + m + 1 + x1];
      const rb = (((A & M) * h + (B & M) * f >>> 4 & M) * w + ((D & M) * h + (E & M) * f >>> 4 & M) * v) >>> 4;
      const gl = (((A >>> 8 & M) * h + (B >>> 8 & M) * f >>> 4 & M) * w + ((D >>> 8 & M) * h + (E >>> 8 & M) * f >>> 4 & M) * v) >>> 4;
      const land = gl >>> 16 & 255, q = i * 8;
      let kc = 0, kw = 0, own = 0.94;
      if (C) {
        const Y = lon[i] + cu >>> 0, a = Y >>> s, z = Y >>> s - 4 & 15;
        kc = (C[b + a] * (16 - z) + C[b + (a + 1 & m)] * z) / 4080; kw = C[b + (a - (6 >> l) & m)] / 255;
        own += 0.7 * (kc - kw); if (own < 0.55) own = 0.55; else if (own > 1.15) own = 1.15;
        const t = 1 - thin * land; kc *= t; kw *= t;
      }
      const g = (1 - 0.94 * kc) * (1 - 0.55 * kw * (1 - kc)), cl = kc * 0.94 * own * Q[q + 6];
      let r = (LIN[rb & 255] * g + cl * 0.97) * Q[q] + Q[q + 3], gg = (LIN[gl & 255] * g + cl * 0.985) * Q[q + 1] + Q[q + 4], bb = (LIN[rb >>> 16 & 255] * g + cl) * Q[q + 2] + Q[q + 5];
      const t = Q[q + 7];
      if (t < 0) { const a = -t * (1 - land / 255) * (1 - kc); r += a; gg += a * 0.93; bb += a * 0.8; }
      else if (t > 0 && N) { const c = (N[b + x] * h + N[b + x1] * f) / 4080, a = c * c * t * (1 - 0.8 * kc); r += a; gg += a * 0.56; bb += a * 0.24; }
      px[k] = (OUT[r * 16384 | 0] | OUT[gg * 16384 | 0] << 8 | OUT[bb * 16384 | 0] << 16 | alpha[i] << 24) >>> 0;
    }
  }
  T.ctx.putImageData(T.img, 0, 0);
}

/* ------------------------------------------------------------------ the two together */

/** Size it for the layout Lo at d device px a css px: MPF.box, the picture (n px a side, k of the canvas's px each) and where
 * on the canvas it goes, on whole pixels so nothing is drawn soft. */
function mpfSize(Lo, d, saver) {
  const full = Lo.r * d, k = MPF.gl ? 1 : Math.max(1, full * 2 / (saver ? MFACE.resSaver : MFACE.res)), R = full / k, n = Math.ceil(R * MFACE.halo + 1) * 2;
  const x = Math.round(Lo.px * d - n * k / 2), y = Math.round(Lo.py * d - n * k / 2);
  MPF.box = { n, k, R, x, y, cx: (Lo.px * d - x) / k, cy: (Lo.py * d - y) / k };
  MPF.ringAt = { R: full, x: Math.round(Lo.px * d), y: Math.round(Lo.py * d) };
  mpfPictures(full * 2);
}

/** Before the planet first shows: one of the two things made once a size, the Ring or the pixels' table, so neither holds the page up for long. False when both are there. */
function mpfMake(L) {
  if (!MPF.ring) { mpfRing(MPF.ringAt.R, L); return true; }
  if (!MPF.gl && !MPF.tab) { mpfPrep(L); return true; }
  return false;
}
/** The planet as it stands at time t (MPF.pic, drawn by mpfPaint). */
function mpfFace(t, st) {
  const TAU = Math.PI * 2, turn = -st.rot / TAU, cloud = MFACE.cloudAt - (t - MPLANET.t0) / MPLANET.clouds + (MFACE.lon + 180) / 360;
  if (!MPF.ground) mpfPut('atlas', MPL.map.atlas === 'ok' ? MPL.map.img : mpfOwnFace());
  if (MPF.gl && mpfDrawGl(st, turn, cloud)) { MPF.pic = MPF.gl.c; return; }
  if (!MPF.S) mpfRead('atlas', MPL.map.atlas === 'ok' ? MPL.map.img : mpfOwnFace()); // (the graphics card has just failed)
  mpfShade(st, turn, cloud);
  MPF.pic = MPF.tab.c;
}
/** The map the menu made itself (js/menuplanet.js: mplMakeMap), as a picture: when none can be had. */
function mpfOwnFace() {
  const A = MPL.map, c = document.createElement('canvas');
  c.width = A.W; c.height = A.H;
  const g = c.getContext('2d'), d = g.createImageData(A.W, A.H);
  for (let t = 0; t < A.W * A.H; t++) { d.data[t * 4] = A.tex[t * 3]; d.data[t * 4 + 1] = A.tex[t * 3 + 1]; d.data[t * 4 + 2] = A.tex[t * 3 + 2]; d.data[t * 4 + 3] = 255; }
  g.putImageData(d, 0, 0);
  return c;
}

/** Put a picture on the canvas at its own pixels: the planet, or a half of the Ring ('back', 'front'). */
function mpfPaint(g, what, L) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (what === 'planet') { const B = MPF.box; if (B.k === 1) g.drawImage(MPF.pic, B.x, B.y); else { g.imageSmoothingQuality = 'high'; g.drawImage(MPF.pic, B.x, B.y, B.n * B.k, B.n * B.k); } }
  else { const at = MPF.ringAt, r = mpfRing(at.R, L); g.drawImage(r[what], at.x - r.w / 2, at.y - r.h / 2); }
  g.restore();
}

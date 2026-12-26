'use strict';
/*
 * War scars on the natural land look (R.land: js/land-look.js; with the look off nothing here runs, and paintScarGround in js/render.js paints
 * them as it always has). What is scarred, and how much, is the game's own (S.crater, S.ash; scarFieldsAt): this is only what it looks like.
 *
 * Burnt ground is the land's own ground, only darker: soot and ash are laid over it as a stain (multiplied), so its ripples, stones and grass
 * still show, and each biome has its own tones (LAND_SCAR.look): grey dust on Argos, dirty snow on the Polar Caps, violet soil in The Bloom.
 * Earth that is thrown up stands in clods, lit from the upper left. All of it is one field over the map that runs smoothly from tile to tile and
 * whose edge wanders and frays (landScarGround), so it never shows a tile's side or corner. The craters' and the shell holes' pictures
 * (scar-crater, scar-hole) are put into the land's own earth once for each biome (landScarArt). Painted into the ground with the rest of it.
 */
const LAND_SCAR = {
  m: 24,                                    // samples a tile
  wander: 0.30,                             // how far (tiles) an edge wanders to either side
  // The layers: grass dying back round the fighting, a light scorch, ash, torn earth. cut: how much of a layer there must be before it shows; fade: how softly it
  // begins; sway and fray: how far broad and fine noise carry and break up its edge; mottle: how unevenly it lies.
  layer: [{ cut: 0.42, fade: 0.55, sway: 0.20, fray: 0.10, mottle: 0.30 }, { cut: 0.38, fade: 0.40, sway: 0.14, fray: 0.16, mottle: 0.42 }, { cut: 0.34, fade: 0.26, sway: 0, fray: 0.17, mottle: 0.34 }, { cut: 0.40, fade: 0.24, sway: 0, fray: 0.22, mottle: 0.12 }],
  glass: [0.22, 0.22, 0.26],                // a nuclear blast's glass
  // By biome, what each layer leaves of the ground's own colour, and the earth its craters are dug in. Where grass covers the soil, that's a little toward the soil's.
  look: {
    desert: { lay: [[0.81, 0.80, 0.81], [0.62, 0.60, 0.62], [0.30, 0.32, 0.40], [0.64, 0.58, 0.56]], earth: [172, 120, 78] },
    jungle: { lay: [[0.97, 0.73, 0.81], [0.76, 0.55, 0.70], [0.42, 0.27, 0.52], [0.86, 0.50, 0.80]], earth: [122, 96, 66] },
    polar: { lay: [[0.89, 0.88, 0.86], [0.72, 0.70, 0.68], [0.41, 0.40, 0.40], [0.66, 0.63, 0.61]], earth: [186, 192, 198] },
    autumn: { lay: [[0.84, 0.84, 0.92], [0.62, 0.64, 0.76], [0.35, 0.44, 0.70], [0.66, 0.70, 0.90]], earth: [118, 88, 62] },
    savanna: { lay: [[0.84, 0.78, 0.81], [0.62, 0.58, 0.62], [0.32, 0.34, 0.50], [0.68, 0.62, 0.68]], earth: [158, 126, 84] },
    tropical: { lay: [[0.84, 0.82, 0.81], [0.66, 0.64, 0.62], [0.36, 0.36, 0.39], [0.70, 0.64, 0.58]], earth: [206, 184, 144] },
    springs: { lay: [[0.84, 0.82, 0.82], [0.65, 0.63, 0.63], [0.36, 0.36, 0.41], [0.67, 0.60, 0.55]], earth: [188, 160, 118] },
    swamp: { lay: [[0.89, 0.81, 0.86], [0.68, 0.62, 0.72], [0.38, 0.36, 0.56], [0.66, 0.54, 0.66]], earth: [92, 80, 56] },
    volcanic: { lay: [[0.81, 0.81, 0.82], [0.64, 0.64, 0.66], [0.38, 0.38, 0.41], [0.58, 0.57, 0.59]], earth: [100, 93, 90] },
    lunar: { lay: [[0.82, 0.82, 0.82], [0.65, 0.65, 0.67], [0.37, 0.37, 0.40], [0.63, 0.63, 0.65]], earth: [142, 143, 148] },
    alien: { lay: [[0.84, 0.78, 0.81], [0.66, 0.62, 0.64], [0.38, 0.37, 0.38], [0.68, 0.58, 0.60]], earth: [122, 92, 134] },
    hollow: { lay: [[0.84, 0.82, 0.84], [0.66, 0.64, 0.66], [0.37, 0.37, 0.38], [0.62, 0.59, 0.64]], earth: [112, 102, 130] },
  },
  g: null, F: null, // (kept between paintings: the stain's sheet and the fields)
};
function landScarLook() { return LAND_SCAR.look[R.land.b] || LAND_SCAR.look.desert; }

/** A scar's sheet (ART `key`: scar-hole, scar-crater) in the earth of the look in hand: as light and dark as it is drawn, in that earth's colour. */
function landScarArt(key) {
  const art = ART[key]; if (!art) return null;
  return landPic(key, () => {
    const w = art.img.width, h = art.img.height, c = landCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }), E = landScarLook().earth; g.drawImage(art.img, 0, 0);
    let im; try { im = g.getImageData(0, 0, w, h); } catch (e) { return art; } // (as it is, where a picture can't be read: a page opened from a file)
    const d = im.data, L = [0, 1, 2].map((k) => { const T = new Uint8Array(256); for (let v = 0; v < 256; v++) { const x = v / 138; T[v] = Math.min(255, x < 1 ? E[k] * x : E[k] + (255 - E[k]) * Math.min(1, (x - 1) * 0.55)); } return T; }); // (138: the lit rim's own lightness)
    for (let k = 0; k < d.length; k += 4) if (d[k + 3]) { const v = (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8; d[k] = L[0][v]; d[k + 1] = L[1][v]; d[k + 2] = L[2][v]; }
    g.putImageData(im, 0, 0); return { img: c, frames: art.frames, cols: art.cols, x1: true };
  });
}

/** The scarred ground of tiles i0..i1 x j0..j1 (one unit a tile; clipped to them by who calls). */
function landScarGround(ctx, i0, j0, i1, j1, px) {
  const C = LAND_SCAR, W = i1 - i0 + 4, H = j1 - j0 + 4, F = C.F && C.F.length >= W * H * 6 ? C.F : (C.F = new Float32Array(W * H * 6)); let x0 = W, y0 = H, x1 = -1, y1 = -1, glassy = 0;
  F.fill(0, 0, W * H * 6);
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { // (two tiles more to each side: an edge wanders)
    const f = scarFieldsAt(i0 - 2 + a, j0 - 2 + b, true); if (!f[1] && !f[2] && !f[3] && !f[4]) continue; const o = (b * W + a) * 6; for (let k = 0; k < 6; k++) F[o + k] = f[k + 1]; if (f[5]) glassy = 1;
    if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
  }
  if (x1 < 0) return;
  // The tiles any of it can reach: one more each way.
  const a0 = Math.max(2, x0 - 1), b0 = Math.max(2, y0 - 1), a1 = Math.min(W - 2, x1 + 2), b1 = Math.min(H - 2, y1 + 2); if (a0 >= a1 || b0 >= b1) return;
  const M = Math.min(C.m, Math.max(6, px)), w = (a1 - a0) * M + 2, h = (b1 - b0) * M + 2, I = i0 - 2, J = j0 - 2; // (tile (a, b) of the fields is (I + a, J + b) of the map)
  let g = C.g; if (!g) g = C.g = landCanvas(1, 1).getContext('2d', { willReadFrequently: true }); if (g.canvas.width < w + 2 || g.canvas.height < h + 2) { g.canvas.width = Math.max(g.canvas.width, 2 ** Math.ceil(Math.log2(w + 2))); g.canvas.height = Math.max(g.canvas.height, 2 ** Math.ceil(Math.log2(h + 2))); }
  const im = g.createImageData(w, h), d = im.data, [soft, grit] = landGrain(), L = landScarLook().lay, T = C.layer, G = C.glass, P = [0, 0, 0, 0], V = [0, 0, 0, 0], A = [0, 0, 0, 0];
  for (let y = 0, o = 0; y < h; y++) {
    const Y = J + b0 + (y - 0.5) / M, v1 = ((Y * 19) | 0) & 255, v2 = ((Y * 24 + 0.5) | 0) & 255, v3 = ((Y * 7) | 0) + 71 & 255;
    for (let x = 0; x < w; x++, o += 4) { // (sample x stands at tile (x - 0.5) / M: half a sample in, and one more to each side, so that two paintings meet)
      const X = I + a0 + (x - 0.5) / M, u1 = ((X * 19) | 0) & 255, u2 = ((X * 24 + 0.5) | 0) & 255, n1 = soft[v1 * 256 + u1], n2 = soft[(v1 * 256 + 23040 & 65535) + (u1 + 131 & 255)], n3 = grit[v2 * 256 + u2], n4 = soft[v3 * 256 + (((X * 7) | 0) + 29 & 255)];
      const fx = clamp(X + C.wander * clamp(n1, -1, 1) - I, 1, W - 1.001), fy = clamp(Y + C.wander * clamp(n2, -1, 1) - J, 1, H - 1.001), a = fx | 0, b = fy | 0, u = fx - a, v = fy - b;
      const wx = [0.5 * (1 - u) * (1 - u), 0.75 - (u - 0.5) * (u - 0.5), 0.5 * u * u], wy = [0.5 * (1 - v) * (1 - v), 0.75 - (v - 0.5) * (v - 0.5), 0.5 * v * v];
      let any = 0, gl = 0, ch = 0; P[0] = P[1] = P[2] = P[3] = V[0] = V[1] = V[2] = V[3] = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = (clamp(b + q, 0, H - 1) * W + clamp(a + p, 0, W - 1)) * 6, k = wx[p + 1] * wy[q + 1]; for (let l = 0; l < 4; l++) { const f = F[c + l]; if (f) { P[l] += k; V[l] += k * f; any = 1; } } gl += k * F[c + 4]; ch += k * F[c + 5]; }
      let r = 1, gg = 1, bb = 1;
      if (any) for (let l = 0; l < 4; l++) { // (from the bottom up; each stains what is under it)
        A[l] = 0; if (P[l] < 0.1) continue; const t = T[l]; let s = clamp((P[l] - t.cut + t.fray * (n3 + 0.5 * n4) + t.sway * (n1 + n4)) / t.fade + 0.5, 0, 1); s = A[l] = s * s * (3 - 2 * s) * V[l] / P[l]; if (s < 0.004) continue;
        let q = 1 + t.mottle * (0.6 * n4 + 0.35 * n1 + 0.30 * n3), [cr, cg, cb] = L[l];
        if (l === 2 && gl > 0) { cr += (G[0] - cr) * gl; cg += (G[1] - cg) * gl; cb += (G[2] - cb) * gl; q += (1 - q) * gl; }
        if (l === 3) { const k = 256, e = grit[((v2 - 1) & 255) * k + ((u2 - 1) & 255)] - grit[((v2 + 1) & 255) * k + ((u2 + 1) & 255)]; q -= (0.16 + 0.12 * ch) * e; } // (clods, lit from the upper left)
        r *= 1 + (cr * q - 1) * s; gg *= 1 + (cg * q - 1) * s; bb *= 1 + (cb * q - 1) * s;
      }
      d[o] = clamp(r, 0, 1) * 255; d[o + 1] = clamp(gg, 0, 1) * 255; d[o + 2] = clamp(bb, 0, 1) * 255; d[o + 3] = 255;
    }
  }
  g.fillStyle = '#fff'; g.fillRect(0, 0, w + 2, h + 2); // (or the last painting's dark would show along this one's sides)
  g.putImageData(im, 0, 0); ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  ctx.drawImage(g.canvas, 0, 0, w, h, I + a0 - 1 / M, J + b0 - 1 / M, w / M, h / M); ctx.restore();
  if (px >= 12) for (let b = b0; b < b1; b++) for (let a = a0; a < a1; a++) { const o = (b * W + a) * 6; if (F[o + 2] || F[o + 3]) landScarBits(ctx, I + a, J + b, F[o + 2], F[o + 3], F[o + 4]); }
}
/** What lies loose on tile (i, j)'s scarred ground: flecks of pale ash and cinders where it burned (ash), lumps of earth where it was torn up (torn), a sheen on glass. */
function landScarBits(ctx, i, j, ash, torn, glass) {
  const h = (k, n) => hash2(i * 7 + k, j * 5 + n, 6431), E = landScarLook().earth, U = 1 / 32; ctx.save(); ctx.translate(i, j);
  const dot = (x, y, r, sq, an, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, r, r * sq, an, 0, 7); ctx.fill(); };
  if (glass) for (let k = 0; k < 3; k++) dot(0.15 + 0.7 * h(k, 1), 0.15 + 0.7 * h(k, 2), (4 + 7 * h(k, 3)) * U, 0.10, -0.5 + 0.4 * h(k, 4), `rgba(176,206,222,${0.09 + 0.13 * h(k, 5)})`);
  else if (ash) for (let k = 0; k < 11 * ash; k++) { const x = h(k, 11), y = h(k, 12), pale = h(k, 13) < 0.72; dot(x, y, (pale ? 0.35 + 0.55 * h(k, 14) : 0.5 + 0.9 * h(k, 14)) * U, 0.7, 3 * h(k, 15), pale ? `rgba(206,202,196,${0.20 + 0.34 * h(k, 16)})` : 'rgba(10,9,9,0.55)'); }
  if (torn > 0.3) for (let k = 0; k < 13 * torn; k++) { const x = h(k, 21), y = h(k, 22), r = (0.5 + 1.1 * h(k, 23) ** 2) * U, q = 0.55 + 0.45 * h(k, 24); dot(x + r * 0.5, y + r * 0.6, r * 1.15, 0.75, 0.6, 'rgba(8,6,6,0.38)'); dot(x, y, r, 0.78, 3 * h(k, 25), `rgba(${E.map((v) => (v * q) | 0).join()},0.92)`); }
  ctx.restore();
}

/* The mound (and what lies round it), as a relief: a height for every point of the map, painted with roots and stones, lit, and then seen from the game's slant.
 *
 * x right, y down the map, heights in tiles; p pixels a tile. A point at height z shows k = 0.6494 z further up the screen, as in march.c. It costs a hundredth of a ray
 * marcher, so it can be drawn at full size with all its bark and clods.
 *
 * gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp relief.c -o relief.so -lm   (driven by pieces.py) */
#include <math.h>
#include <stdlib.h>
#include <string.h>
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sm(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float mx(float a, float b, float t) { return a + (b - a) * t; }
static inline unsigned hs(int x, int y, int z) { unsigned h = (unsigned)x * 374761393u + (unsigned)y * 668265263u + (unsigned)z * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static inline float h2(int x, int y, int z) { return (hs(x, y, z) & 0xffffff) / 8388607.5f - 1.f; }
/* smooth noise, -1 to 1, of seed s */
static inline float n2(float x, float y, int s) {
  int i = (int)floorf(x), j = (int)floorf(y); float a = x - i, b = y - j, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
#define G(p, q) (h2(i + p, j + q, s) * (a - p) + h2(i + p, j + q, s + 77) * (b - q))
  return 1.25f * mx(mx(G(0, 0), G(1, 0), u), mx(G(0, 1), G(1, 1), u), v);
}
static inline float fb(float x, float y, int s, int o) { float r = 0, a = 0.55f; for (int i = 0; i < o; i++) { r += a * n2(x, y, s + i * 5); float t = x * 1.63f - y * 1.21f + 3.1f; y = x * 1.21f + y * 1.63f - 1.7f; x = t; a *= 0.5f; } return r; }
/* the nearest of scattered points: how far (in cells), which */
static inline float wo(float x, float y, int s, float *id, float *f2) { int i = (int)floorf(x), j = (int)floorf(y); float a = 9, c = 9; for (int q = -1; q < 2; q++) for (int p = -1; p < 2; p++) { float X = i + p + 0.5f + 0.44f * h2(i + p, j + q, s) - x, Y = j + q + 0.5f + 0.44f * h2(i + p, j + q, s + 9) - y, d = X * X + Y * Y; if (d < a) { c = a; a = d; *id = h2(i + p, j + q, s + 23); } else if (d < c) c = d; } *f2 = sqrtf(c); return sqrtf(a); }

/* mat: 0 floor (nothing), 1 earth, 2 root, 3 stone. grp: 1 lies on the floor round the mound */
typedef struct { int W, H; float p; float *z, *hr, *al, *gl; unsigned char *mat, *grp; } R;

/* earth over the shape z0 (tiles; below 0: none): clods, crumbs, stones in it, crevices. */
void earth(int W, int H, float p, float x0, float y0, const float *z0, float *z, float *al, float *gl, unsigned char *mat) {
#pragma omp parallel for schedule(dynamic, 16)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    size_t q = (size_t)j * W + i; float x = x0 + (i + 0.5f) / p, y = y0 + (j + 0.5f) / p, b = z0[q]; al[3 * q] = al[3 * q + 1] = al[3 * q + 2] = 0; gl[q] = 0; mat[q] = 0; z[q] = 0; if (b < -0.30f) continue;
    float wx = x + 0.16f * n2(x * 1.7f, y * 1.7f, 1) + 0.03f * n2(x * 9, y * 9, 2), wy = y + 0.16f * n2(x * 1.7f, y * 1.7f, 3) + 0.03f * n2(x * 9, y * 9, 4), id, i2, i3, i4, f2, g2, e2, d2;
    float A = wo(wx * 1.5f, wy * 1.9f, 11, &id, &f2), B = wo(wx * 3.7f, wy * 4.6f, 12, &i2, &g2), C = wo(wx * 9.5f, wy * 11.5f, 13, &i3, &e2), D = wo(x * 21, y * 25, 14, &i4, &d2), f = fb(x * 7, y * 8, 15, 4), big = fb(x * 0.75f, y * 0.9f, 16, 4), dry = sm(-0.25f, 0.35f, fb(x * 0.8f, y * 1.0f, 17, 3));
    float s1 = i2 > 0.50f ? 1 - sm(0.34f, 0.44f, B + 0.05f * f) : 0, s3 = i3 > 0.62f ? 1 - sm(0.34f, 0.44f, C) : 0, st = fmaxf(s1, s3);        /* stones, small and smaller */
    float cx = x * 0.62f + 4 + 0.05f * n2(x * 6, y * 6, 20), cy = y * 0.75f - 2 + 0.05f * n2(x * 6, y * 6, 21), zz = fb(cx, cy, 18, 4); { float g1 = (fb(cx + 0.012f, cy, 18, 4) - zz) / 0.0194f, g3 = (fb(cx, cy + 0.012f, 18, 4) - zz) / 0.016f; zz /= sqrtf(g1 * g1 + g3 * g3) + 0.15f; } /* (now in tiles) */
    float gate = sm(0.05f, 0.35f, n2(x * 0.50f, y * 0.6f, 19)), wd = 0.010f + 0.012f * gate, cr = (1 - sm(wd * 0.6f, wd * 1.6f, fabsf(zz))) * gate;
    float h = 0.20f * (0.55f - A * A) * (id > 0 ? 1 : 0.35f) + 0.085f * (0.5f - B * B) * (i2 > -0.3f ? 1 : 0.3f) + 0.030f * (0.45f - C * C) + 0.010f * (0.4f - D * D) + 0.045f * f + 0.26f * big + 0.050f * s1 * (1 - B * 1.6f) + 0.020f * s3 - 0.10f * cr;
    float v = b + h * sm(-0.3f, 0.25f, b) - 0.05f; if (v < 0.004f) continue; z[q] = v; mat[q] = 1;
    float t = (0.62f + 0.70f * dry) * (1 + 0.45f * f + 0.10f * i3 + 0.16f * i2 * 0.5f), c[3] = {0.058f * t, 0.044f * t, 0.050f * t}, u = (1 + 0.5f * f) * (0.8f + 0.35f * i2), so[3] = {0.112f * u, 0.108f * u, 0.126f * u};
    for (int k = 0; k < 3; k++) al[3 * q + k] = mx(c[k], so[k], 0.9f * st) * (1 - 0.85f * cr); gl[q] = cr;
  }
}
/* one root: pts x, y, z, r (tiles, m of them, dense); c its colour; glow; grp. hr: how high the highest root is at each point, buried or not */
void root(int W, int H, float p, float x0, float y0, const float *P, int m, const float *c, float glow, int seed, int grp, float *z, float *hr, float *al, float *gl, unsigned char *mat, unsigned char *gr) {
  float s0 = 0; const float fs = seed * 7.31f;
  for (int k = 0; k + 1 < m; k++) {
    const float *a = P + 4 * k, *b = a + 4; float ax = (a[0] - x0) * p, ay = (a[1] - y0) * p, bx = (b[0] - x0) * p, by = (b[1] - y0) * p, dx = bx - ax, dy = by - ay, ll = dx * dx + dy * dy + 1e-6f, L = sqrtf(ll), rm = fmaxf(a[3], b[3]) * 1.12f * p + 1, len = L / p;
    int i0 = (int)fmaxf(0, floorf(fminf(ax, bx) - rm)), i1 = (int)fminf(W - 1, ceilf(fmaxf(ax, bx) + rm)), j0 = (int)fmaxf(0, floorf(fminf(ay, by) - rm)), j1 = (int)fminf(H - 1, ceilf(fmaxf(ay, by) + rm));
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
      float qx = i + 0.5f - ax, qy = j + 0.5f - ay, u = cl((qx * dx + qy * dy) / ll, 0, 1), ex = qx - dx * u, ey = qy - dy * u, r = mx(a[3], b[3], u), d = sqrtf(ex * ex + ey * ey) / p; if (d >= r * 1.1f) continue;
      float s = s0 + len * u, side = ((-ex * dy + ey * dx) / L) / p / r, kn = 1 + 0.10f * n2(s / r * 0.35f, fs, 31), e = d / (r * kn); if (e >= 1) continue; float cz = mx(a[2], b[2], u), rd = sqrtf(1 - e * e), top = cz + r * rd; size_t q = (size_t)j * W + i; if (top + 0.10f * r < hr[q] && top + 0.10f * r < z[q]) continue;
      /* its bark: strands running along it that twist slowly round it, split, and close again */
      float an = asinf(cl(side / kn, -1, 1)), l = s / r, tw = an + 0.22f * l * ((seed & 1) ? 1 : -1) * 0.35f, be = 0.55f * n2(l * 0.38f, an * 0.9f + fs, 32) + 0.16f * n2(l * 1.3f, an * 2.0f + fs, 41), v = (tw + be) * 1.75f + fs, w1 = fabsf(n2(v, l * 0.16f, 33)), w2 = fabsf(n2(v * 2.2f, l * 0.36f, 34)), w3 = fabsf(n2(v * 4.8f, l * 0.9f, 35)), pl = n2(v * 1.4f, l * 1.2f, 36), kt = n2(l * 0.55f, an * 0.5f + fs, 37);
      float bg = sm(0.035f, 0.10f, r), R1 = sm(0, 0.30f, w1), R2 = sm(0, 0.30f, w2), op = sm(-0.35f, 0.25f, n2(l * 0.8f + 9, v * 0.7f, 42)), ck = bg * (1 - sm(0.02f, 0.09f, fabsf(n2(v * 0.8f, l * 0.75f, 43)))), dd = 0.32f * mx(0.75f, R1, op) + 0.15f * R2 * op + 0.06f * w3 + 0.09f * bg * pl + (0.08f + 0.16f * bg) * kt * fabsf(kt) - 0.07f * ck - 0.36f, zz = top + dd * r * (0.25f + 0.75f * rd);
      if (zz > hr[q]) hr[q] = zz; if (zz <= z[q]) continue;
      z[q] = zz; mat[q] = 2; gr[q] = grp; float f = fb(v * 1.1f, l * 0.6f, 38, 3), g = n2(v * 9, l * 1.8f, 39), t = (0.46f + 0.36f * mx(0.8f, R1, op) + 0.24f * R2) * (1 - 0.35f * ck) * (1 + 0.45f * f + 0.16f * g), gate = sm(0.10f, 0.45f, n2(s * 0.5f + fs, fs, 40)), o = (1 - sm(0.010f, 0.055f, w1)) * gate * sm(0.03f, 0.10f, r);
      for (int n = 0; n < 3; n++) al[3 * q + n] = c[n] * t; gl[q] = o * glow;
    }
    s0 += len;
  }
}
/* one stone: a convex block with n faces: F: nx, ny, nz, d (tiles, from its middle), top faces */
void stone(int W, int H, float p, float x0, float y0, const float *c3, float r, const float *F, int n, const float *c, int seed, int grp, float *z, float *al, float *gl, unsigned char *mat, unsigned char *gr) {
  int i0 = (int)fmaxf(0, (c3[0] - r - x0) * p), i1 = (int)fminf(W - 1, (c3[0] + r - x0) * p), j0 = (int)fmaxf(0, (c3[1] - r - y0) * p), j1 = (int)fminf(H - 1, (c3[1] + r - y0) * p);
  for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
    float x = x0 + (i + 0.5f) / p - c3[0], y = y0 + (j + 0.5f) / p - c3[1], t = 9, t2 = 9, bo = -9; int w = 0; float wx = x + 0.05f * r * n2(x * 5 / r, y * 5 / r, seed), wy = y + 0.05f * r * n2(x * 5 / r, y * 5 / r, seed + 1);
    for (int k = 0; k < n; k++) { const float *f = F + 4 * k; float s = f[3] - f[0] * wx - f[1] * wy; if (f[2] > 0.03f) { float v = s / f[2]; if (v < t) { t2 = t; t = v; w = k; } else if (v < t2) t2 = v; } else if (f[2] < -0.03f) bo = fmaxf(bo, s / f[2]); else if (s < 0) t = -9; }
    if (t < bo || t < -2 * r) continue; float fn = fb(x * 6 / r * 0.35f + seed, y * 6 / r * 0.35f, 51, 4), zz = c3[2] + t + 0.05f * r * fn - 0.03f * r * (1 - sm(0, 0.10f * r, t2 - t)); size_t q = (size_t)j * W + i; if (zz <= z[q]) continue;
    z[q] = zz; mat[q] = 3; gr[q] = grp; gl[q] = 0; float g = (1 + 0.45f * fn + 0.10f * n2(x * 40, y * 40, 52)) * (0.88f + 0.22f * h2(w, seed, 5)); for (int k = 0; k < 3; k++) al[3 * q + k] = c[k] * g;
  }
}
/* a shaft unrolled: x round it (0: its front; tiles), y up it from the floor (tiles); height: out from its radius R. Round worn stone with n grooves wound round it, tw a turn's share each tile. */
void skin(int W, int H, float p, float x0, float y0, float Rr, float tw, int n, int seed, float worn, float *z, float *al, unsigned char *mat) {
  const float f0 = seed * 3.7f;
#pragma omp parallel for schedule(dynamic, 16)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    size_t q = (size_t)j * W + i; float x = x0 + (i + 0.5f) / p, y = y0 + (j + 0.5f) / p, a = x / Rr, w = (a * 0.1591549f + y * tw) * n + 0.035f * n2(x * 1.3f + f0, y * 0.9f, 1) + 0.012f * n2(x * 5 + f0, y * 5, 2) + f0 * 0.31f, g = fabsf(w - floorf(w) - 0.5f) * 2; /* 0: the middle of the groove, 1: the crown between two */
    float f = fb(x * 5 + f0, y * 5, 3, 5), big = fb(x * 1.1f + f0, y * 0.8f, 4, 3), bed = fb(x * 0.5f + f0, y * 3.4f + 0.3f * f, 5, 3), id, d2, ch = wo(x * 2.3f + f0 + 0.2f * f, y * 2.0f, 6, &id, &d2), hit = id > 0.45f ? 1 - sm(0.20f, 0.42f, ch) : 0;
    float cx = x * 0.9f + f0 + 0.04f * n2(x * 7, y * 7, 8), cy = y * 0.55f + 0.04f * n2(x * 7, y * 7, 9), zz = fb(cx, cy, 10, 3); { float g1 = (fb(cx + 0.012f, cy, 10, 3) - zz) / 0.0133f, g3 = (fb(cx, cy + 0.012f, 10, 3) - zz) / 0.0218f; zz /= sqrtf(g1 * g1 + g3 * g3) + 0.2f; } float cr = (1 - sm(0.006f, 0.018f, fabsf(zz))) * sm(0.0f, 0.35f, n2(x * 0.8f + f0, y * 0.6f, 11));
    float rib = sqrtf(cl(1 - (1 - g) * (1 - g), 0, 1)), cut = 1 - sm(0.06f, 0.42f + 0.10f * f, g), ed = sm(0.25f, 0.45f, g) * (1 - sm(0.45f, 0.8f, g));
    z[q] = Rr * (0.085f * (rib - 1) - 0.105f * cut) - 0.055f * hit * worn * (0.35f + 0.65f * ed) + 0.020f * f + 0.030f * big + 0.010f * bed - 0.012f * cr + 0.24f * Rr * expf(-y * 3.2f); mat[q] = 3;
    float t = (1 + 0.50f * f + 0.55f * big + 0.34f * bed) * mx(0.34f, 1, sm(0.10f, 0.46f, g)) * (1 - 0.7f * cr) * (1 + 0.16f * hit) * (1 + 0.12f * n2(x * 40, y * 40, 12)), v = sm(-0.1f, 0.5f, n2(x * 1.7f + f0, y * 1.1f, 13));
    al[3 * q] = t * mx(0.186f, 0.158f, v); al[3 * q + 1] = t * mx(0.178f, 0.146f, v); al[3 * q + 2] = t * mx(0.206f, 0.186f, v);
  }
}
/* a shaft seen at the slant: its picture W1 x H1 from (px0, py0) (tiles, 0, 0: the middle of its foot). out: rgba, og: glow, oy: how near the viewer (its y) */
void shaft(int W, int H, float p, float x0, float y0, float Rr, const float *z, const float *al, const float *gl, const unsigned char *mat, const float *L, const float *lk, int W1, int H1, float px0, float py0, float *out, float *og, float *oy) {
  const float K = 0.6494f; float zm = 0; for (size_t q = 0; q < (size_t)W * H; q++) if (z[q] > zm) zm = z[q];
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < H1; j++) for (int i = 0; i < W1; i++) {
    float sx = px0 + (i + 0.5f) / p, sy = py0 + (j + 0.5f) / p, ym = Rr + zm + 0.01f; size_t o = (size_t)j * W1 + i; out[4 * o + 3] = 0; if (fabsf(sx) > ym) continue; float y = sqrtf(fmaxf(ym * ym - sx * sx, 0)); int ok = 0, I = 0, J = 0;
    for (; y > 0; y -= 0.45f / p) { float h = (y - sy) / K, r = sqrtf(sx * sx + y * y), a = atan2f(sx, y); if (h < 0) break; I = (int)((a * Rr - x0) * p); J = (int)((h - y0) * p); if (I < 1 || I >= W - 1 || J >= H - 1) continue; if (J < 1) J = 1; if (r <= Rr + z[(size_t)J * W + I]) { ok = 1; break; } }
    if (!ok) continue; size_t q = (size_t)J * W + I; float a = atan2f(sx, y), hu = (z[q + 1] - z[q - 1]) * 0.5f * p, hv = (z[q + W] - z[q - W]) * 0.5f * p, nn = 1 / sqrtf(hu * hu + hv * hv + 1), nu = -hu * nn, nv = -hv * nn, nr = nn, sa = sinf(a), ca = cosf(a); float n[3] = {nu * ca + nr * sa, -nu * sa + nr * ca, nv}, lu = L[0] * ca - L[1] * sa, lr = L[0] * sa + L[1] * ca, lv = L[2];
    float s = 1, back = sm(-0.35f, 0.05f, lr), c = z[q] + 0.003f; lr = fmaxf(lr, 0.03f); { float hl = sqrtf(lu * lu + lv * lv), t = 1.5f; while (s > 0.02f && t < 0.6f * p) { int X = I + (int)(lu / hl * t), Y = J + (int)(lv / hl * t); float k = c + lr / hl * t / p; if (k > zm || X < 0 || Y < 0 || X >= W || Y >= H) break; float v = 0.5f + (k - z[(size_t)Y * W + X]) * p / (0.12f * t + 1.2f); if (v < s) s = v; t += 0.8f + 0.03f * t; } s = cl(s, 0, 1) * back; }
    float ao = 0; for (int k = 0; k < 10; k++) { float b = k * 0.6283f + 0.7f * h2(i & 3, j & 3, 3), cb = cosf(b), sb = sinf(b), m = 0, r = 2; for (int t = 0; t < 7; t++) { int X = I + (int)(cb * r), Y = J + (int)(sb * r); if (X < 0 || Y < 0 || X >= W || Y >= H) break; float g = (z[(size_t)Y * W + X] - z[q]) * p / r; if (g > m) m = g; r *= 1.7f; } ao += 1 - m / sqrtf(1 + m * m); } ao = powf(ao / 10, 1.6f) * 1.1f;
    float nl = cl(n[0] * L[0] + n[1] * L[1] + n[2] * L[2], 0, 1), h = (y - sy) / K, low = expf(-h * 1.1f) * (0.45f + 0.55f * n[1]) * ao, vw = cl(n[1] * 0.5446f + n[2] * 0.8387f, 0, 1), rim = powf(1 - vw, 2.0f) * sm(0.2f, 0.95f, n[0]) * ao; const float *A = al + 3 * q, key[3] = {0.98f, 0.96f, 1.06f}, fi[3] = {0.46f, 0.44f, 0.78f}, vi[3] = {0.55f, 0.24f, 1.0f};
    for (int k = 0; k < 3; k++) out[4 * o + k] = A[k] * (key[k] * lk[0] * nl * s + fi[k] * lk[1] * ao * (0.55f + 0.45f * n[1]) + vi[k] * (lk[2] * low + lk[3] * rim)); out[4 * o + 3] = 1; og[o] = gl[q]; oy[o] = y;
  }
}
/* lit, then seen at a slant. L: the key's direction; out: rgba (linear), glow, group and height, at the same scale, its top row oy0 (tiles). */
void show(int W, int H, float p, float y0, const float *z, const float *hr, const float *al, const float *gl, const unsigned char *mat, const unsigned char *gr, const float *L, const float *lk, float oy0, int OH, float *out, float *og, float *pos) {
  int w = W / 2, h = H / 2; float *lo = malloc(sizeof(float) * w * h), *ao = malloc(sizeof(float) * w * h), *sh = malloc(sizeof(float) * (size_t)W * H);
#pragma omp parallel for
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { const float *q = z + (size_t)(2 * j) * W + 2 * i; lo[j * w + i] = 0.25f * (q[0] + q[1] + q[W] + q[W + 1]); }
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { /* how much of the dark overhead it sees */
    float c = lo[j * w + i], s = 0; for (int k = 0; k < 10; k++) { float a = k * 0.6283185f + 0.6f * h2(i & 3, j & 3, 3), ca = cosf(a), sa = sinf(a), m = 0, r = 1.5f; for (int t = 0; t < 8; t++) { int X = i + (int)(ca * r), Y = j + (int)(sa * r); if (X < 0 || Y < 0 || X >= w || Y >= h) break; float g = (lo[Y * w + X] - c) * p * 0.5f / r; if (g > m) m = g; r *= 1.72f; } s += 1 - m / sqrtf(1 + m * m); } s /= 10; ao[j * w + i] = powf(s, 1.7f) * 1.12f; }
  float hl = sqrtf(L[0] * L[0] + L[1] * L[1]), sx = L[0] / hl, sy = L[1] / hl, up = L[2] / hl;
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) { /* is the key hidden from it */
    float c = z[(size_t)j * W + i] + 0.004f, r = 1, t = 1.5f; while (r > 0.02f) { float X = i + sx * t, Y = j + sy * t, k = c + up * t / p; if (k > 5.2f || X < 1 || Y < 1 || X >= W - 2 || Y >= H - 2) break; float d = k - z[(size_t)(int)Y * W + (int)X]; float v = 0.5f + d * p / (0.075f * t + 1.2f); if (v < r) r = v; t += 0.8f + t * 0.030f; } sh[(size_t)j * W + i] = cl(r, 0, 1); }
  const float K = 0.6494f; float hx = L[0], hy = L[1] + 0.5446f, hz = L[2] + 0.8387f, hn = 1 / sqrtf(hx * hx + hy * hy + hz * hz); hx *= hn; hy *= hn; hz *= hn;
#pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < W; i++) {
    float top = 1e9f; float P[8], N[8]; int have = 0;
    for (int j = H - 2; j >= 1; j--) { /* from the front to the back */
      size_t q = (size_t)j * W + i; int l = i > 0 ? 1 : 0, r = i < W - 1 ? 1 : 0; float s = (j + 0.5f) - K * z[q] * p - (oy0 - y0) * p; if (have && s >= top) continue;
      float nx = -(z[q + r] - z[q - l]) * 0.5f * p, ny = -(z[q + W] - z[q - W]) * 0.5f * p, nz = 1 / sqrtf(nx * nx + ny * ny + 1); nx *= nz; ny *= nz; int m = mat[q];
      float a = ao[(j / 2 < h ? j / 2 : h - 1) * w + (i / 2 < w ? i / 2 : w - 1)], nl = cl(nx * L[0] + ny * L[1] + nz * L[2], 0, 1), sd = sh[q]; const float *A = al + 3 * q; N[4] = 0; N[5] = m == 0 ? 0 : 1; N[6] = gr[q]; N[7] = z[q];
      if (m == 0) { N[0] = sd; N[1] = a; N[2] = 0; N[3] = -1; N[4] = 0; }
      else {
        float sp = powf(cl(nx * hx + ny * hy + nz * hz, 0, 1), 18) * (m == 3 ? 0.06f : 0.022f) * sd, low = expf(-fmaxf(z[q], 0) * 0.9f) * (0.35f + 0.65f * (1 - nz)) * (0.3f + 0.7f * a), fl = cl(0.35f + 0.5f * ny + 0.45f * nz, 0, 1), dust = m == 2 ? 0.45f * sm(0.80f, 0.98f, nz) * a : 0;
        float key[3] = {0.98f, 0.96f, 1.06f}, fi[3] = {0.46f, 0.44f, 0.78f}, vi[3] = {0.55f, 0.24f, 1.0f}, du[3] = {0.070f, 0.055f, 0.062f};
        for (int k = 0; k < 3; k++) { float c = mx(A[k], du[k], dust); N[k] = c * (key[k] * lk[0] * nl * sd + fi[k] * lk[1] * a * (0.35f + 0.65f * fl) + vi[k] * lk[2] * low) + sp * lk[0]; }
        float seam = 0; if (m == 1 && hr[q] > -5) { float x = (float)i / p, y = (float)j / p, d = z[q] - hr[q]; seam = (1 - sm(0.002f, 0.020f, d)) * sm(0.16f, 0.45f, n2(x * 0.9f, y * 1.1f, 61)); }
        N[4] = m == 1 ? fmaxf(gl[q], seam) : gl[q]; N[3] = 1;
      }
      if (!have) { have = 1; top = ceilf(s) + 1; memcpy(P, N, sizeof P); }
      int a0 = (int)ceilf(s - 0.5f), a1 = (int)ceilf(top - 0.5f); float sp = top - s; /* the screen's pixels between this point and the one in front of it */
      for (int y = a0; y < a1; y++) { if (y < 0 || y >= OH) continue; float t = sp > 1e-3f ? cl((y + 0.5f - s) / sp, 0, 1) : 0, dk = 1 - 0.62f * sm(2.0f, 7.0f, sp) * sm(0, 3, y + 0.5f - s); if (P[5] != N[5]) t = 0; /* (a drop: its side is in the dark) */ float *o = out + 4 * ((size_t)y * W + i), *g = og + (size_t)y * W + i, *e = pos + 2 * ((size_t)y * W + i); for (int k = 0; k < 3; k++) o[k] = mx(N[k], P[k], t) * (N[3] > 0 ? dk : 1); o[3] = N[3]; *g = mx(N[4], P[4], t) * dk; e[0] = N[6]; e[1] = N[7]; }
      top = s; memcpy(P, N, sizeof P);
    }
  }
  free(lo); free(ao); free(sh);
}

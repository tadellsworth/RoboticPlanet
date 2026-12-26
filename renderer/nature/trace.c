/* The landmarks of nature (js/landmarks.js, ART_GUIDE "Batch 32"): a small path tracer over solid shapes made of noise, cracks and layers.
 *
 * World: x right, y down the map, z up, 1 = one tile. A point at height z shows K of it further up the screen (0.6494, the buildings' slant of
 * 57 degrees; 0 for what lies flat), and the ground is the map itself, so a piece stands exactly on its tiles. The ground is not drawn: it catches the
 * piece's shadow, and what a scene lays on it (gnd: scree, dust, foam). A shape is a function that says how far a point is from it (shape),
 * worked out once on a grid to find the way, and again at each point that is hit, with all its detail.
 *
 * One run gives every hour: the light of the sky, and of the sun in three places (day and night: upper left; morning: right; evening:
 * low left) come out apart, and landmarks.py mixes them.
 *
 * gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp trace.c -o trace.so -lm   (landmarks.py builds and drives it) */
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v3(float a, float b, float c) { V r = {a, b, c}; return r; }
static inline V add(V a, V b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v3(a.x * s, a.y * s, a.z * s); }
static inline V had(V a, V b) { return v3(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V nrm(V a) { float l = len(a); return mul(a, 1.f / (l > 1e-9f ? l : 1e-9f)); }
static inline V cross(V a, V b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sm(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float mx(float a, float b, float t) { return a + (b - a) * t; }
static inline V mxv(V a, V b, float t) { return add(mul(a, 1 - t), mul(b, t)); }
static inline float smin(float a, float b, float k) { float h = fmaxf(k - fabsf(a - b), 0) / k; return fminf(a, b) - h * h * k * 0.25f; }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
/* a colour as it is written (sRGB, 0xrrggbb), linear */
static inline float li(float c) { return c <= 0.04045f ? c / 12.92f : powf((c + 0.055f) / 1.055f, 2.4f); }
static inline V hex(unsigned c) { return v3(li((c >> 16 & 255) / 255.f), li((c >> 8 & 255) / 255.f), li((c & 255) / 255.f)); }

/* ------------------------------------------------------------------ noise */
static inline unsigned hs(int x, int y, int z) { unsigned h = (unsigned)x * 374761393u + (unsigned)y * 668265263u + (unsigned)z * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 15; h *= 2654435761u; return h ^ (h >> 16); }
static inline float h3(int x, int y, int z) { return (hs(x, y, z) & 0xffffff) / 8388607.5f - 1.f; }
static inline float h01(int x, int y, int z) { return (hs(x, y, z) & 0xffffff) / 16777215.f; }
static float vn(V p) { /* smooth noise, -1 to 1 */
  int i = (int)floorf(p.x), j = (int)floorf(p.y), k = (int)floorf(p.z); float x = p.x - i, y = p.y - j, z = p.z - k;
  float u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
#define G(a, b, c) ({ unsigned h_ = hs(i + a, j + b, k + c); float gx = ((h_ & 1023) / 511.5f - 1), gy = ((h_ >> 10 & 1023) / 511.5f - 1), gz = ((h_ >> 20 & 1023) / 511.5f - 1); gx * (x - a) + gy * (y - b) + gz * (z - c); })
  float a = mx(mx(G(0, 0, 0), G(1, 0, 0), u), mx(G(0, 1, 0), G(1, 1, 0), u), v), b = mx(mx(G(0, 0, 1), G(1, 0, 1), u), mx(G(0, 1, 1), G(1, 1, 1), u), v);
#undef G
  return 1.35f * mx(a, b, w);
}
static inline float n3(float x, float y, float z) { return vn(v3(x, y, z)); }
static float fbm(V p, int o) { float s = 0, a = 0.55f; for (int i = 0; i < o; i++) { s += a * vn(p); p = v3(p.x * 1.62f - p.y * 1.21f + 7.1f, p.x * 1.21f + p.y * 1.62f - 3.7f, p.z * 2.05f + 1.3f); a *= 0.5f; } return s; }
/* the nearest of scattered points: its distance and the next one's, which it is, and the way from it */
static void wor(V p, int s, float *f1, float *f2, int *id, V *way) {
  int i = (int)floorf(p.x), j = (int)floorf(p.y), k = (int)floorf(p.z); float a = 99, b = 99;
  for (int c = -1; c < 2; c++) for (int d = -1; d < 2; d++) for (int e = -1; e < 2; e++) {
    int x = i + c, y = j + d, z = k + e; unsigned h = hs(x + s, y - 3 * s, z + 7 * s);
    V q = v3(p.x - x - 0.5f - 0.42f * ((h & 1023) / 511.5f - 1), p.y - y - 0.5f - 0.42f * ((h >> 10 & 1023) / 511.5f - 1), p.z - z - 0.5f - 0.42f * ((h >> 20 & 1023) / 511.5f - 1)); float l = dot(q, q);
    if (l < a) { b = a; a = l; *id = (int)(h & 0x7fffffff); *way = q; } else if (l < b) b = l;
  }
  *f1 = sqrtf(a); *f2 = sqrtf(b);
}
/* Broken rock: every lump a flat face of its own height and tilt, with a crack round it. `cr` gathers the cracks. */
static float brk(V p, float f, float tilt, float step, float crack, int s, float *cr) {
  float a, b; int id; V w; wor(mul(p, f), s, &a, &b, &id, &w);
  float r = tilt * (w.x * h3(id, 1, s) + w.y * h3(id, 2, s) + w.z * h3(id, 3, s)) + step * h3(id, 4, s), c = 1 - sm(0.01f, 0.09f, b - a);
  if (cr) *cr = fmaxf(*cr, c); return (r - crack * c) / f;
}

/* ------------------------------------------------------------------ what a scene gives */
typedef struct { V alb; float a; float f0, rough; V emit; float aux; float thin; V tcol; float lift, in; } M; /* colour, how solid, mirror, its own light, a mask for the game's moving parts, how light goes through it, lit from above like spray, 1 where it runs out into the map's own rock (no shadow there) */
static int SC; static float PR[16];
static float K = 0.6494f;
static float shape(V p);
static void mat(V p, V n, M *m);
/* what lies on the ground at (x, y): its colour and how much of it covers the ground */
static V gnd(float x, float y, float *a, float *aux);
static V GCOL = {0.2f, 0.18f, 0.15f};

typedef struct { unsigned s; } Rn;
static inline float rn(Rn *r) { r->s ^= r->s << 13; r->s ^= r->s >> 17; r->s ^= r->s << 5; return (r->s & 0xffffff) / 16777216.f; }
#include "scenes.h"

/* ------------------------------------------------------------------ the grid */
static float *GR; static int gx, gy, gz; static V g0; static float gs;
#define GI(i, j, k) (((size_t)(k) * gy + (j)) * gx + (i))
static void build(V lo, V hi, float s) {
  g0 = lo; gs = s; gx = ((int)ceilf((hi.x - lo.x) / s) / 4 + 1) * 4 + 1; gy = ((int)ceilf((hi.y - lo.y) / s) / 4 + 1) * 4 + 1; gz = ((int)ceilf((hi.z - lo.z) / s) / 4 + 1) * 4 + 1;
  free(GR); GR = malloc(sizeof(float) * (size_t)gx * gy * gz);
  int cx = (gx - 1) / 4 + 1, cy = (gy - 1) / 4 + 1, cz = (gz - 1) / 4 + 1; float *C = malloc(sizeof(float) * (size_t)cx * cy * cz);
#pragma omp parallel for collapse(2) schedule(dynamic, 8)
  for (int k = 0; k < cz; k++) for (int j = 0; j < cy; j++) for (int i = 0; i < cx; i++) C[((size_t)k * cy + j) * cx + i] = shape(v3(lo.x + i * 4 * s, lo.y + j * 4 * s, lo.z + k * 4 * s));
#pragma omp parallel for collapse(2) schedule(dynamic, 8)
  for (int k = 0; k < gz; k++) for (int j = 0; j < gy; j++) for (int i = 0; i < gx; i++) {
    int a = i / 4 < cx - 1 ? i / 4 : cx - 2, b = j / 4 < cy - 1 ? j / 4 : cy - 2, c = k / 4 < cz - 1 ? k / 4 : cz - 2; float u = i / 4.f - a, v = j / 4.f - b, w = k / 4.f - c;
#define Q(p, q, r) C[((size_t)(c + r) * cy + b + q) * cx + a + p]
    float d = mx(mx(mx(Q(0, 0, 0), Q(1, 0, 0), u), mx(Q(0, 1, 0), Q(1, 1, 0), u), v), mx(mx(Q(0, 0, 1), Q(1, 0, 1), u), mx(Q(0, 1, 1), Q(1, 1, 1), u), v), w), mn = 99;
    for (int q = 0; q < 8; q++) mn = fminf(mn, fabsf(Q(q & 1, q >> 1 & 1, q >> 2)));
#undef Q
    GR[GI(i, j, k)] = mn > 9 * s ? d : shape(v3(lo.x + i * s, lo.y + j * s, lo.z + k * s));
  }
  free(C);
}
static inline float look(V p) {
  float x = (p.x - g0.x) / gs, y = (p.y - g0.y) / gs, z = (p.z - g0.z) / gs; if (x < 0 || y < 0 || z < 0 || x >= gx - 1 || y >= gy - 1 || z >= gz - 1) return 99;
  int i = (int)x, j = (int)y, k = (int)z; x -= i; y -= j; z -= k; const float *q = GR + GI(i, j, k); size_t r = gx, l = (size_t)gx * gy;
  return mx(mx(mx(q[0], q[1], x), mx(q[r], q[r + 1], x), y), mx(mx(q[l], q[l + 1], x), mx(q[l + r], q[l + r + 1], x), y), z);
}
/* along o + t d to the shape: how far, or -1 past `far` or out of the box. With `fine`, found again with all its detail. */
static float cast(V o, V d, float far, int fine) {
  /* into the box */
  V hi = v3(g0.x + (gx - 1.01f) * gs, g0.y + (gy - 1.01f) * gs, g0.z + (gz - 1.01f) * gs); float t0 = 0, t1 = far;
#define AX(c) { float iv = 1.f / (fabsf(d.c) > 1e-8f ? d.c : 1e-8f), a = (g0.c + 1e-4f - o.c) * iv, b = (hi.c - o.c) * iv; if (a > b) { float t = a; a = b; b = t; } t0 = fmaxf(t0, a); t1 = fminf(t1, b); }
  AX(x) AX(y) AX(z)
#undef AX
  if (t0 >= t1) return -1;
  float t = t0, last = t0;
  for (int i = 0; i < 600 && t < t1; i++) {
    float g = look(add(o, mul(d, t)));
    if (g < 0) {
      float a = last, b = t; if (!fine) { for (int n = 0; n < 5; n++) { float c = 0.5f * (a + b); if (look(add(o, mul(d, c))) < 0) b = c; else a = c; } return b; }
      a = fmaxf(t0, a - gs * 0.8f); if (shape(add(o, mul(d, b))) > 0) b += gs * 0.6f; for (int n = 0; n < 9; n++) { float c = 0.5f * (a + b); if (shape(add(o, mul(d, c))) < 0) b = c; else a = c; } return b;
    }
    last = t; t += fmaxf(g * 0.7f, gs * 0.35f);
  }
  return -1;
}
static V normal(V p, float e) { V n = v3(0, 0, 0); static const float Q[4][3] = {{1, -1, -1}, {-1, -1, 1}, {-1, 1, -1}, {1, 1, 1}}; for (int i = 0; i < 4; i++) { V k = v3(Q[i][0], Q[i][1], Q[i][2]); n = add(n, mul(k, shape(add(p, mul(k, e))))); } return nrm(n); }

/* ------------------------------------------------------------------ light */
static V SUN[3]; static float WIDE[3] = {0.05f, 0.06f, 0.06f};
static V around(V n, float u, float v) { float r = sqrtf(u), a = 6.2831853f * v; V t = fabsf(n.z) < 0.9f ? nrm(cross(n, v3(0, 0, 1))) : nrm(cross(n, v3(1, 0, 0))), b = cross(n, t); return nrm(add(add(mul(t, r * cosf(a)), mul(b, r * sinf(a))), mul(n, sqrtf(fmaxf(0, 1 - u))))); }
static V FILL; /* (a softer light from the front, so that the sides toward us are not black) */
static inline float sky(V d) { float f = fmaxf(0, dot(d, FILL)); return 0.55f + 0.50f * cl(d.z, 0, 1) + 0.25f * fmaxf(0, dot(d, SUN[0])) + 1.15f * f * f; }
typedef struct { V sky, sun[3], em; } Lt;
static inline V jig(V l, float w, Rn *r) { return nrm(add(l, v3((rn(r) - 0.5f) * 2 * w, (rn(r) - 0.5f) * 2 * w, (rn(r) - 0.5f) * 2 * w))); }
/* the sun on a point, through what light goes through */
static float sunon(V p, V n, V l, Rn *r) { float t = cast(add(p, mul(n, 0.008f)), l, 12, 0); (void)r; return t < 0 ? 1 : 0; }
static float EPS = 0.004f;

static void trace(V o, V d, V T, int depth, Rn *r, Lt *L) {
  for (; depth < 4; depth++) {
    float tg = d.z < -1e-5f ? -o.z / d.z : 1e9f, t = cast(o, d, fminf(tg, 30), depth < 1);
    V p, n, alb; M m; memset(&m, 0, sizeof m); m.rough = 1; m.a = 1;
    if (t < 0) {
      if (tg > 1e8f) { float s = sky(d); L->sky = add(L->sky, mul(T, s)); return; }
      p = add(o, mul(d, tg)); n = v3(0, 0, 1); float a = 0, aux; V c = gnd(p.x, p.y, &a, &aux); alb = mxv(GCOL, c, a);
    } else { p = add(o, mul(d, t)); n = normal(p, depth < 1 ? EPS : 0.02f); if (dot(n, d) > 0) n = mul(n, -1); mat(p, n, &m); alb = m.alb; }
    L->em = add(L->em, had(T, m.emit));
    for (int i = 0; i < 3; i++) { V l = jig(SUN[i], WIDE[i], r); float c = dot(n, l); if (c > 0) { float v = sunon(p, n, l, r); if (v > 0) L->sun[i] = add(L->sun[i], mul(had(T, alb), c * v)); } if (m.thin > 0) { float th = 0; V q = add(p, mul(l, 0.03f)); for (int s = 0; s < 7; s++) { if (look(q) < 0) th += 0.09f; q = add(q, mul(l, 0.09f)); } float v = m.thin * expf(-th * 3.2f); L->sun[i] = add(L->sun[i], mul(had(T, m.tcol), v)); } }
    T = had(T, alb); if (fmaxf(T.x, fmaxf(T.y, T.z)) < 0.02f) return;
    o = add(p, mul(n, 0.01f)); d = around(n, rn(r), rn(r));
  }
}

/* W x H pixels of ppt a tile, the ground's (x0, y0) at the top left. out: 20 floats a pixel:
 * 0 solid  1 the mask  2-4 sky  5-13 sun (three hours)  14-16 its own light  17 ground seen  18-21 its share of light left (sky, three suns) */
#define NO 22
int nout(void) { return NO; }
void setup(int scene, const float *par, int n, const float *lo, const float *hi, float pitch, float k, const float *gc) {
  SC = scene; K = k; memset(PR, 0, sizeof PR); for (int i = 0; i < n && i < 16; i++) PR[i] = par[i]; GCOL = v3(gc[0], gc[1], gc[2]);
  SUN[0] = nrm(v3(-7, -6.5f, 15)); SUN[1] = nrm(v3(14, -5, 10.5f)); SUN[2] = nrm(v3(-14, -4, 8.2f)); /* (as the buildings' are: renderer/lib.js) */
  FILL = nrm(v3(-0.25f, 0.80f, 0.55f));
  prepare(); build(v3(lo[0], lo[1], lo[2]), v3(hi[0], hi[1], hi[2]), pitch);
}
void render(int W, int H, float ppt, float x0, float y0, int spp, int seed, float *out) {
  V dir = nrm(v3(0, -K, -1)); float top = g0.z + (gz - 1) * gs; EPS = 0.45f / ppt;
#pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    float *q = out + ((size_t)j * W + i) * NO; memset(q, 0, NO * sizeof(float)); Rn r = {(hs(i, j, seed) | 1u)}; int g = (int)(sqrtf((float)spp) + 0.5f);
    for (int s = 0; s < g * g; s++) {
      float sx = x0 + (i + (s % g + rn(&r)) / g) / ppt, sy = y0 + (j + (s / g + rn(&r)) / g) / ppt; V o = v3(sx, sy + K * top, top); float w = 1.f / (g * g);
      float tg = top / -dir.z, t = cast(o, dir, tg, 1), left = 1; V low = v3(sx, sy, 0); /* (where the ground is seen: on top of what thins out over it) */
      if (t >= 0) {
        V p = add(o, mul(dir, t)), n = normal(p, EPS); if (dot(n, dir) > 0) n = mul(n, -1); M m; memset(&m, 0, sizeof m); m.a = 1; m.rough = 1; mat(p, n, &m); float a = cl(m.a, 0, 1); q[0] += w * a; q[1] += w * m.aux; left = (1 - a) * (1 - m.in); if (a < 1) low = add(p, mul(n, 0.004f));
        if (a > 0) {
          Lt L; memset(&L, 0, sizeof L); V T = v3(1, 1, 1); L.em = m.emit; V po = p; if (m.lift > 0) { n = nrm(mxv(n, v3(-0.25f, 0.10f, 0.9f), m.lift * 0.75f)); p = add(p, v3(0, m.lift * 0.45f, m.lift * 0.1f)); }
          for (int k = 0; k < 3; k++) { V l = jig(SUN[k], WIDE[k], &r); float c = dot(n, l), v = c > 0 ? sunon(p, n, l, &r) : 0; if (v > 0) { L.sun[k] = add(L.sun[k], mul(m.alb, c)); if (m.f0 > 0) { V h = nrm(sub(l, dir)); float nh = fmaxf(0, dot(n, h)), e = 2 / (m.rough * m.rough) + 1, F = m.f0 + (1 - m.f0) * powf(1 - fmaxf(0, dot(h, l)), 5), sp = F * (e + 8) / 25.f * powf(nh, e) * c; L.sun[k] = add(L.sun[k], v3(sp, sp, sp)); } }
            if (m.thin > 0) { float th = 0; V z = add(p, mul(l, 0.03f)); for (int s2 = 0; s2 < 8; s2++) { if (look(z) < 0) th += 0.08f; z = add(z, mul(l, 0.08f)); } float tr = m.thin * expf(-th * 2.6f); L.sun[k] = add(L.sun[k], mul(m.tcol, tr)); } }
          if (m.f0 > 0) { V nn = jig(n, m.rough * 0.5f, &r), rd = sub(dir, mul(nn, 2 * dot(dir, nn))); float F = m.f0 + (1 - m.f0) * powf(1 - fmaxf(0, -dot(dir, n)), 5); if (rd.z > 0) { float ht = cast(add(p, mul(n, 0.01f)), rd, 12, 0); float sk = ht < 0 ? sky(rd) : 0.10f; L.sky = add(L.sky, v3(F * sk, F * sk, F * sk)); } }
          p = po; T = m.alb; trace(add(p, mul(n, 0.01f)), around(n, rn(&r), rn(&r)), T, 1, &r, &L);
          float wa = w * a; q[2] += wa * L.sky.x; q[3] += wa * L.sky.y; q[4] += wa * L.sky.z; for (int k = 0; k < 3; k++) { q[5 + 3 * k] += wa * L.sun[k].x; q[6 + 3 * k] += wa * L.sun[k].y; q[7 + 3 * k] += wa * L.sun[k].z; }
          q[14] += wa * L.em.x; q[15] += wa * L.em.y; q[16] += wa * L.em.z;
        }
      }
      if (left > 0.002f) { /* the ground: its shadow, and what lies on it */
        V p = low, n = v3(0, 0, 1); float a = 0, ax = 0; V c = gnd(sx, sy, &a, &ax); float se[4]; V d = around(n, rn(&r), rn(&r)); float ht = cast(add(p, v3(0, 0, 0.012f)), d, 12, 0); se[0] = ht < 0 ? sky(d) / 1.05f : 0.22f; for (int k = 0; k < 3; k++) { V l = jig(SUN[k], WIDE[k], &r); se[k + 1] = sunon(p, n, l, &r); }
        float wa = w * left * a; q[1] += w * left * ax; q[0] += wa; q[2] += wa * c.x * se[0]; q[3] += wa * c.y * se[0]; q[4] += wa * c.z * se[0]; for (int k = 0; k < 3; k++) { float f = wa * se[k + 1] * SUN[k].z; q[5 + 3 * k] += f * c.x; q[6 + 3 * k] += f * c.y; q[7 + 3 * k] += f * c.z; }
        wa = w * left * (1 - a); q[17] += wa; for (int k = 0; k < 4; k++) q[18 + k] += wa * se[k];
      }
    }
  }
}

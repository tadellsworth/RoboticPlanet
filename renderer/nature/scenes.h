/* The shapes and stuff of each landmark (trace.c): its solid, its matter, what it lays on the ground. */

/* Beds of rock, one on another: which bed a height is in, and how far up it (0 to 1). Their thickness varies. */
static float bed(float z, float th, int s, int *k) { float u = z / th + 0.38f * sinf(z * 5.1f / th * 0.31f + s) + 100; int i = (int)floorf(u); *k = i; return u - i; }

/* ------------------------------------------------------------------ 0: the Long Falls */
#define FH 1.62f
static inline float fmid(float z) { return 0.03f + 0.045f * sinf(z * 2.6f + 0.6f); }                       /* the middle of the main fall at height z */
static inline float fhalf(float z) { float t = 1 - cl(z / FH, 0, 1); return 0.33f + 0.14f * t + 0.10f * sm(0.52f, 0.60f, t) + 0.05f * n3(z * 3, 2, 8); }
/* A side trickle: from ledge to ledge, each fall of it a little aside of the last, running along the ledge between them; it stops, goes behind moss and shows again lower down. */
static float trickle(float x, float z, float x0, float w, int s, float top) {
  int k; float u = bed(z, 0.23f, 3, &k), a = x0 + 0.13f * h3(k, 1, s), b = x0 + 0.13f * h3(k - 1, 1, s), f = sm(0.20f, 0.02f, u), c = a + (b - a) * f + 0.018f * n3(z * 9, s, 82), on = sm(-0.30f, -0.08f, n3(z * 1.5f + s * 1.7f, 0.5f, 83)) * sm(top + 0.03f, top - 0.05f, z);
  float wd = w * (0.65f + 0.7f * h01(k, 2, s)) * (1 + 1.1f * sm(0.22f, 0.05f, u) + fabsf(b - a) * 3.0f * f * (1 - f)); return on * (1 - sm(0.25f * wd, wd, fabsf(x - c + 0.010f * n3(x * 22, z * 5, 84)))) * (0.70f + 0.30f * sm(0.7f, 0.2f, u));
}
/* How much water is at (x, z) of the face: the broad mass, and the threads it breaks into */
static float fwater(float x, float z, float *broad) {
  float t = 1 - cl(z / FH, 0, 1), c = fmid(z), hw = fhalf(z), e = (x - c) / hw, w = 0.05f * n3(x * 6, z * 1.2f, 3);
  float m = 1 - sm(0.72f, 1.06f, fabsf(e + 0.16f * n3(x * 9, z * 2.2f, 1))), q = x + 0.03f * n3(x * 3, z * 2.5f, 7) + w;
  float s1 = trickle(x, z, -0.86f, 0.046f, 91, 1.36f), s2 = trickle(x, z, 0.83f, 0.034f, 92, 1.16f), s3 = trickle(x, z, -0.56f, 0.024f, 93, 0.92f), s4 = trickle(x, z, 1.18f, 0.022f, 94, 0.70f);
  float side = fmaxf(fmaxf(s1, s4), fmaxf(s2, s3)); *broad = fmaxf(m, side * 0.5f);
  float th = 0.55f * n3(q * 15, z * 1.5f, 11) + 0.42f * n3(q * 34, z * 2.6f, 12) + 0.28f * n3(q * 70, z * 5, 13), gap = 0.40f * n3(q * 7, z * 0.9f + 3, 14);
  float body = m * cl(0.56f + 1.35f * th + 1.30f * gap - 0.34f * e * e + 0.30f * sm(0.80f, 1.0f, t) + 0.55f * sm(0.10f, 0.0f, t), 0, 1), thr = side * cl(0.62f + 1.5f * th + 0.5f * n3(x * 5, z * 5, 83), 0, 1);
  return fmaxf(sm(0.10f, 0.85f, body), sm(0.15f, 0.8f, thr) * 0.92f);
}
static inline float fchan(float y) { return 0.03f + 0.17f * sinf((y + 0.25f) * 3.1f) + 0.05f * sinf(y * 9); }     /* the stream on top, how it winds */
static float ftop(float x, float y, float *ch) {
  float s = fabsf(x + 0.05f + 0.07f * n3(x * 2, y * 2, 21)), side = x < 0 ? 0.0f : 0.07f, H = FH * (1 - 0.10f * sm(0.66f, 0.80f, s + side) - 0.09f * sm(1.04f, 1.14f, s - side) - 0.22f * sm(1.33f, 1.41f, s + 0.5f * side) - 0.34f * sm(1.46f, 1.54f, s) - 0.40f * sm(1.56f, 1.66f, s)) + 0.09f * n3(x * 1.9f, y * 1.9f, 22) + 0.10f * cl(-y - 0.4f, 0, 1);
  float d = (x - fchan(y)) / (0.20f + 0.05f * n3(y * 4, 0, 23)); *ch = expf(-d * d * d * d); return H - 0.24f * expf(-d * d * d * d);
}
static float fface(float x, float z) {
  float s = fabsf(x), y = 0.03f + 0.09f * n3(x * 1.3f, 0.4f, 24) - 0.30f * (z / FH) - 0.20f * expf(-x * x / 0.24f) + 0.10f * expf(-(s - 0.95f) * (s - 0.95f) / 0.05f) - 0.30f * sm(1.05f, 1.6f, s);
  int k; float u = bed(z + 0.05f * n3(x * 1.4f, 0, 25), 0.23f, 3, &k); int b = (int)floorf(x * (1.6f + 0.8f * h01(k, 7, 1)) + 5 * h01(k, 8, 2)); y += 0.10f * h3(k, 1, 4) * 0.6f + 0.07f * h3(k, b, 5) - 0.05f * sm(0.86f, 1, u); /* beds and the blocks in them */
  float t = 1 - cl(z / FH, 0, 1); y += 0.13f * expf(-(t - 0.60f) * (t - 0.60f) / 0.006f) * expf(-(x - 0.12f) * (x - 0.12f) / 0.10f); /* the ledge the water breaks on */
  return y;
}
static const float FB[][4] = {{-0.62f, 0.17f, 0.17f, 1}, {-0.34f, 0.27f, 0.11f, 2}, {0.60f, 0.21f, 0.19f, 3}, {0.33f, 0.34f, 0.09f, 4}, {-1.02f, 0.16f, 0.20f, 5}, {1.02f, 0.18f, 0.22f, 6}, {-1.33f, 0.06f, 0.19f, 7}, {1.34f, 0.02f, 0.18f, 8}, {-0.86f, 0.36f, 0.10f, 9}, {0.84f, 0.42f, 0.10f, 10}, {-1.46f, -0.02f, 0.12f, 11}, {1.47f, 0.10f, 0.10f, 12}, {0.06f, 0.33f, 0.07f, 13}, {-1.20f, 0.30f, 0.08f, 14}, {1.26f, 0.32f, 0.10f, 15}};
/* wet stones in the notch where the river goes over */
static const float FN[7][4] = {{-0.27f, -0.42f, 1.52f, 0.12f}, {0.33f, -0.38f, 1.50f, 0.13f}, {0.05f, -0.52f, 1.42f, 0.055f}, {-0.12f, -0.72f, 1.44f, 0.06f}, {0.24f, -0.70f, 1.50f, 0.08f}, {-0.40f, -0.66f, 1.55f, 0.09f}, {0.14f, -0.36f, 1.38f, 0.045f}};
static float falls_shape(V p) {
  V w = add(p, mul(v3(n3(p.x * 2.4f, p.y * 2.4f, p.z * 2.4f), n3(p.x * 2.4f + 9, p.y * 2.4f, p.z * 2.4f), n3(p.x * 2.4f, p.y * 2.4f + 9, p.z * 2.4f)), 0.06f));
  float ch, H = ftop(p.x, p.y, &ch), wt = 0, br = 0; if (p.y > -0.75f) wt = fwater(p.x, p.z, &br);
  float r = brk(v3(w.x, w.y, w.z * 1.3f), 2.1f, 0.34f, 0.16f, 0.10f, 31, 0) + brk(w, 5.2f, 0.36f, 0.14f, 0.09f, 32, 0) + brk(p, 13, 0.30f, 0.10f, 0.06f, 33, 0) + 0.012f * fbm(mul(p, 14), 3);
  float calm = 1 - fmaxf(0.97f * ch * sm(0.30f, 0.06f, p.y - fface(p.x, FH)), 0.85f * br); r *= calm;
  float fy = fface(p.x, p.z), t = 1 - cl(p.z / FH, 0, 1); fy = mx(fy, -0.40f + 0.36f * sqrtf(t) + 0.02f, 0.75f * br * sm(0.03f, 0.2f, 1.2f * br)); fy += 0.035f * wt + 0.02f * br * n3(p.x * 14, p.z * 2, 34);
  float d = smax((p.y - fy) * 0.9f, (p.z - H) * 0.9f, 0.10f) - r;
  for (int i = 0; i < (int)(sizeof FB / sizeof FB[0]); i++) { const float *b = FB[i]; V q = v3(p.x - b[0], p.y - b[1], p.z - b[2] * 0.25f); if (dot(q, q) > 0.3f) { continue; } q.z *= 1.25f; float a = 2.1f * b[3], c = cosf(a), s = sinf(a); q = v3(q.x * c + q.y * s, (-q.x * s + q.y * c) * 1.25f, q.z); float o = len(q) - b[2] * 1.08f; V e = v3(fabsf(q.x), fabsf(q.y), fabsf(q.z)); o = fmaxf(o, fmaxf(e.x + 0.4f * e.y, fmaxf(e.y + 0.3f * e.z, e.z + 0.25f * e.x)) - b[2] * 0.90f); o -= brk(add(p, v3(b[3], 0, 0)), 4.6f, 0.42f, 0.16f, 0.06f, 35, 0) * 0.8f + brk(p, 12, 0.3f, 0.1f, 0.05f, 36, 0) * 0.7f + 0.006f * fbm(mul(p, 22), 2); d = fminf(d, o * 0.85f); }
  if (p.z > 1.1f) for (int i = 0; i < 7; i++) { const float *b = FN[i]; V q = v3(p.x - b[0], (p.y - b[1]) * 1.1f, (p.z - b[2]) * 1.35f); if (dot(q, q) > 0.12f) continue; float o = len(q) - b[3] - brk(add(p, v3(i * 1.7f, 0, 0)), 7, 0.42f, 0.16f, 0.06f, 37, 0) * 0.45f; d = smin(d, o * 0.8f, 0.02f); }
  if (p.z < 0.35f && p.y < 0.6f && p.y > -0.2f) { float ex = fmaxf(0, fabsf(p.x - 0.04f) - 0.34f) / 0.16f, ey = (p.y - 0.10f) / 0.16f, b = 0.15f * expf(-ex * ex - ey * ey), b2 = 0.09f * expf(-(p.x + 0.88f) * (p.x + 0.88f) / 0.006f - (p.y - 0.10f) * (p.y - 0.10f) / 0.008f); b = fmaxf(b, b2); if (b > 0.004f) d = smin(d, (p.z - b * (1 + 0.8f * n3(p.x * 9, p.y * 9, 71) + 0.6f * n3(p.x * 21, p.y * 21, 72)) + 0.012f) * 0.6f, 0.04f); }
  return d * 0.8f;
}
static float froth(V p) { float ex = fmaxf(0, fabsf(p.x - 0.04f) - 0.40f) / 0.16f, ey = (p.y - 0.12f) / 0.20f; return cl(1.5f * expf(-ex * ex - ey * ey) * sm(0.30f, 0.12f, p.z) + 1.4f * expf(-(p.x + 0.88f) * (p.x + 0.88f) / 0.009f - (p.y - 0.10f) * (p.y - 0.10f) / 0.012f) * sm(0.2f, 0.08f, p.z), 0, 1); }
static void falls_mat(V p, V n, M *m) {
  float ch, H = ftop(p.x, p.y, &ch), br = 0, wt = p.y > -0.75f ? fwater(p.x, p.z, &br) : 0, cr = 0; int k; float lip = fface(p.x, p.z); int onface = p.y > fface(0, FH) - 0.12f && p.z < H - 0.06f && p.y < 0.12f; (void)lip;
  bed(p.z + 0.05f * n3(p.x * 1.4f, 0, 25), 0.23f, 3, &k); brk(p, 5.2f, 0.3f, 0.1f, 0.1f, 32, &cr);
  float a = fbm(mul(p, 3.1f), 4), g = fbm(mul(p, 26), 3); V c = mxv(hex(0x565a56), hex(0x86877d), sm(-0.35f, 0.4f, a + 0.35f * h3(k, 3, 9))); c = mul(c, 1 + 0.35f * g); c = mxv(c, hex(0x3c3f3b), 0.55f * cr); c = mxv(c, hex(0x8c7a5a), 0.25f * sm(0.1f, 0.5f, n3(p.x * 2.2f, p.y * 2, p.z * 4 + 3)));
  float lich = sm(0.30f, 0.42f, fbm(mul(p, 9), 3)); c = mxv(c, hex(0xa9ab98), 0.45f * lich);
  float near = fmaxf(expf(-fmaxf(0, fabsf(p.x - 0.03f) - fhalf(p.z)) * 5.5f), fmaxf(expf(-fabsf(p.x + 0.86f) * 7), fmaxf(0.8f * expf(-fabsf(p.x - 0.83f) * 9), 0.6f * expf(-fabsf(p.x + 0.56f) * 10))) * sm(1.4f, 1.1f, p.z)), wet = cl(near * 0.95f + 0.35f * sm(0.4f, 0.05f, p.z) + ch * 0.6f, 0, 1); 
  float ms = sm(-0.05f, 0.35f, fbm(v3(p.x * 2.6f, p.y * 2.6f, p.z * 2.6f + 4), 4) + 0.55f * (n.z - 0.55f) + 0.22f * cr + 0.10f * near - 0.09f) * (1 - ch) * sm(0.10f, 0.30f, p.z); V moss = mul(mxv(hex(0x2f4220), hex(0x5d7637), sm(-0.4f, 0.4f, fbm(mul(p, 17), 3) + 0.2f * n.z)), 0.9f);
  c = mul(c, 1 - 0.58f * wet); c = mxv(c, moss, 0.80f * ms); m->f0 = 0.05f * wet * (1 - 0.7f * ms); m->rough = 0.28f;
  /* the water: white where it is broken, grey-green glass where it slides over the lip */
  float t = 1 - cl(p.z / FH, 0, 1), w = 0;
  if (onface || p.z < H - 0.02f) w = wt * sm(0.25f, 0.02f, p.y - fmaxf(lip, -0.40f + 0.36f * sqrtf(t))) ;
  if (p.y > 0.14f) w = 0; if (p.z > 1.0f) w *= sm(-0.34f, -0.16f, p.y - lip); m->aux = fmaxf(w, 0); w = fmaxf(w, froth(p) * (0.75f + 0.5f * n3(p.x * 12, p.y * 12, p.z * 12))); float s = ch * sm(-0.98f, -0.80f, p.y + 0.12f * n3(p.x * 5, p.y * 3, 6)) * (p.z > H - 0.30f && n.z > 0.2f ? 1 : 0) * sm(0.085f, 0.045f, p.z - H);
  float glass = sm(-0.86f, -0.70f, p.y), rush = cl(0.42f - 0.42f * glass + 0.9f * n3(p.x * 16, p.y * 3.4f, 41) + 0.7f * n3(p.x * 38, p.y * 8, 42), 0, 1); V deep = hex(0x2c4a4a), foam = hex(0xc4d2d4), sw = mxv(deep, foam, cl(rush * (0.8f - 0.35f * glass) + 0.30f * glass * sm(0.30f, 0.50f, n3(p.x * 30, p.y * 1.6f, 43)), 0, 1));   /* smooth and dark for the last quarter of a tile before the lip */
  c = mxv(c, sw, 0.95f * sm(0.25f, 0.6f, s)); float st = 0.5f + 0.9f * n3(p.x * 24, p.z * 1.6f, 61) + 0.7f * n3(p.x * 52, p.z * 3.2f, 62) + 0.35f * n3(p.x * 9, p.z * 7, 63); { float fr = froth(p); st = mx(st, 0.72f + 0.7f * n3(p.x * 15, p.y * 15, p.z * 15) + 0.5f * n3(p.x * 36, p.y * 36, p.z * 36), fr); } float br2 = sm(0.05f, 0.9f, w) * cl(0.10f + 0.80f * st, 0, 1) * (0.35f + 0.65f * fmaxf(sm(0.02f, 0.16f, t + 0.05f * n3(p.x * 13, 1, 64)), froth(p))); V vw = mxv(mxv(hex(0x3f5c64), hex(0x9db4bc), sm(0.0f, 0.55f, br2)), hex(0xf0f5f5), sm(0.62f, 0.98f, br2));   /* (green glass in the gaps and over the lip, blue-grey for most of it, white in the brightest tenth) */ c = mxv(c, vw, sm(0.04f, 0.55f, w)); if (s > 0.4f) { m->f0 = 0.03f; m->rough = 0.2f; } if (w > 0.2f) m->f0 = 0;
  m->alb = c;
  /* it runs out into the map's own rock at the back and the sides, along cracks */
  float bk = sm(-0.95f, -0.66f, p.y + 0.20f * fbm(mul(p, 2.7f), 3) - 0.10f * fmaxf(0, fabsf(p.x) - 0.9f) + 0.16f * cr); { float e = sm(1.62f, 1.40f, fabsf(p.x) + 0.10f * n3(p.y * 4, p.z * 4, 65) + 0.14f * cr); if (p.z > 0.55f) bk = fminf(bk, fmaxf(e, sm(0.95f, 0.55f, p.z))); } if (s > 0.3f) bk = fmaxf(bk, sm(-1.10f, -0.86f, p.y + 0.1f * n3(p.x * 9, p.y * 3, 6))); m->a = bk; m->in = bk < 1 ? 1 : 0; m->lift = w;
}
static V falls_gnd(float x, float y, float *a, float *aux) {
  float hx = fmaxf(0, fabsf(x - 0.04f) - 0.46f), r = sqrtf(hx * hx + fmaxf(0, y - 0.06f) * fmaxf(0, y - 0.06f)), r2 = hypotf(x + 0.88f, y - 0.06f), r3 = hypotf(x - 0.84f, y - 0.06f), an = atan2f(x - 0.04f, y + 0.55f), rr = hypotf(x - 0.04f, y + 0.55f);
  float D = fmaxf(expf(-r * r / 0.10f), fmaxf(0.75f * expf(-r / 0.30f), 0.72f * expf(-fminf(r2, r3) / 0.12f))) * sm(-0.12f, 0.02f, y); float wx = 0.10f * n3(x * 5, y * 5, 2), wy = 0.10f * n3(x * 5, y * 5, 12);
  float rid = 1 - fabsf(1.9f * n3(an * 6.5f + wx * 6, rr * 4.2f + wy * 6, 51)), rid2 = 1 - fabsf(1.9f * n3(x * 13 + wx * 9, y * 13 + wy * 9, 52)), lace = 0.55f * rid + 0.35f * rid2 + 0.25f * n3(x * 34, y * 34, 53);
  float f = sm(0.95f - 1.15f * D, 1.35f - 1.15f * D, lace) * sm(0.06f, 0.30f, D), pale = 0.75f * sm(0.05f, 0.75f, D + 0.12f * fbm(v3(x * 4, y * 4, 3), 3));
  *a = 1 - (1 - f * 0.95f) * (1 - pale); *aux = 0; return mxv(hex(0x6fa3a4), hex(0xdfe9e9), cl(f / fmaxf(*a, 0.01f), 0, 1));
}

/* ------------------------------------------------------------------ 1: the Clock Geyser */
/* its cone of sinter, the terraces it has laid round itself, and the ways its water runs off */
static float gout(float x, float y) { float a = atan2f(y, x), c = cosf(a), s = sinf(a); return 1.30f + 0.06f * s + 0.08f * c + 0.24f * n3(c * 1.5f + 3, s * 1.5f, 1) + 0.12f * n3(c * 3.6f, s * 3.6f + 5, 2) + 0.05f * n3(c * 9, s * 9, 3); }
static float grun(float x, float y, float *age) { /* the run-off: streams that wind, split and join as they go down */
  static const float A[7] = {0.42f, 1.02f, 1.80f, 2.42f, 3.42f, -0.62f, -1.45f}, W[7] = {0.8f, 1.0f, 0.55f, 1.0f, 0.75f, 0.65f, 0.45f}; float r = hypotf(x, y), a = atan2f(y, x), best = 0; *age = r / 1.9f;
  for (int i = 0; i < 7; i++) { float d = a - A[i]; if (d > 3.14159f) d -= 6.2831853f; else if (d < -3.14159f) d += 6.2831853f; if (fabsf(d) > 1.0f) continue; d -= 0.30f * n3(r * 1.6f, i * 5.f, 4) + 0.09f * n3(r * 4.5f, i * 5.f, 5);
    for (int j = 0; j < 3; j++) { float w = (0.035f + 0.055f * r) * W[i] * (j ? 0.7f : 1), off = d * r + (j ? (j == 1 ? 1 : -1) * (0.05f + 0.17f * r) * sm(0.55f, 1.4f, r) * (0.8f + 0.5f * n3(r * 1.8f, i * 3.f + j, 9)) : 0); best = fmaxf(best, (1 - sm(w * 0.2f, w * 1.3f, fabsf(off) + 0.035f * n3(x * 9, y * 9, 6))) * sm(0.20f, 0.42f, r) * (0.6f + 0.4f * W[i]) * (j ? 0.85f : 1)); } }
  return best;
}
static inline float glevel(float q) { return 0.006f + 0.072f * q; }
static float gterr(float x, float y, float *f, int *lv) { /* three or four broad steps, their rims in lobes and a little raised */
  float r = hypotf(x, y), R = gout(x, y), u = 1 - r / R, lobe = 0.35f - fabsf(n3(x * 2.7f + 7, y * 2.7f, 7)) * 0.9f, lobe2 = 0.3f - fabsf(n3(x * 6.5f, y * 6.5f + 3, 8)) * 0.9f;
  u += 0.12f * n3(x * 1.3f, y * 1.3f, 9) * sm(0, 0.3f, u) + 0.080f * lobe * sm(-0.02f, 0.2f, u) + 0.024f * lobe2; float q = powf(fmaxf(u, 0), 0.85f) * 4.7f; int i = (int)floorf(q); *lv = u <= 0 ? -1 : i; *f = q - i;
  if (u <= 0) return u * 0.2f; float tw = sm(-0.42f, 0.02f, n3(x * 1.05f + 2.6f, y * 1.05f, 30)); /* (terraces in some places, a plain apron in others: they come and go) */
  float st = i + sm(0.0f, 0.34f + 0.30f * sm(0.45f, -0.35f, y), *f) + 0.16f * expf(-(*f - 0.36f) * (*f - 0.36f) / 0.008f) - 0.10f * sm(0.42f, 0.60f, *f) * sm(1.0f, 0.85f, *f); return glevel(fmaxf(mx(q, st, tw) - 0.55f, 0)) * sm(0, 0.06f, u);
}
static float gpool(float x, float y, float f, int lv) { /* (a lens lying behind its rim, its ends running out to nothing; 1 where deep) */
  if (lv < 0 || lv > 2) return 0; float a = atan2f(y, x), r = hypotf(x, y), h = 1.45f * n3(cosf(a) * 1.5f + lv * 3.7f + 1.4f, sinf(a) * 1.5f + 2, 24) + 0.22f * n3(x * 4, y * 4, 26) - 0.44f, w = (f - 0.72f) / 0.30f + 0.30f * n3(x * 5, y * 5, 27);
  return cl((h * 2.6f - w * w) * 1.6f, 0, 1) * sm(1.0f, 0.93f, f) * sm(0.02f, 0.10f, f) * sm(0.55f, 0.68f, r) * sm(-0.32f, -0.06f, n3(x * 1.05f + 2.6f, y * 1.05f, 30));
}
static float gheight(float x, float y) {
  float f; int lv; float h = gterr(x, y, &f, &lv), r = hypotf(x * 1.02f, y), wl = 0, k = 0.42f + 0.09f * n3(x / (r + 0.1f) * 1.4f, y / (r + 0.1f) * 1.4f, 10), age, run = grun(x, y, &age), pl = gpool(x, y, f, lv);
  float cone = 0.50f * expf(-powf(r / k, 2.2f)) * (1 + 0.24f * n3(x * 5, y * 5, 11) + 0.12f * n3(x * 11, y * 11, 16)), bead = (1 - sm(0, 0.15f, pl)) * (0.026f * fabsf(n3(x * 17, y * 17, 12)) + 0.014f * fabsf(n3(x * 38, y * 38, 13))) * (0.35f + sm(0.9f, 0.3f, r)) * sm(1.5f, 1.2f, r);
  h += cone + bead - 0.022f * run * sm(0.3f, 0.6f, r) + (0.004f * fbm(v3(x * 30, y * 30, 1), 3) + 0.010f * fbm(v3(x * 8, y * 8, 1), 3)) * (1 - sm(0, 0.15f, pl)) ; wl = glevel(lv + 0.98f - 0.55f); h = mx(h, wl, sm(0.0f, 0.12f, pl) * 0.94f);   /* (water lies level) */
  float vx = x + 0.025f * n3(y * 9, 1, 14), vy = y * 1.12f + 0.025f * n3(x * 9, 5, 14), v = hypotf(vx, vy); h -= 0.42f * (1 - sm(0.075f, 0.150f, v)) - 0.035f * expf(-(v - 0.175f) * (v - 0.175f) / 0.0016f); return h;
}
static float geyser_shape(V p) {
  float d = (p.z - gheight(p.x, p.y)) * 0.55f;
  /* lumps of old sinter broken off, round its foot */
  static const float B[][3] = {{1.10f, 0.80f, 0.070f}, {1.25f, 0.64f, 0.045f}, {-1.12f, 0.74f, 0.055f}, {-1.34f, -0.40f, 0.065f}, {0.50f, 1.46f, 0.050f}, {1.42f, -0.28f, 0.055f}, {-0.42f, 1.48f, 0.042f}, {0.90f, -1.04f, 0.05f}};
  for (int i = 0; i < 8; i++) { V q = v3(p.x - B[i][0], p.y - B[i][1], (p.z - B[i][2] * 0.3f) * 1.3f); if (dot(q, q) > 0.05f) continue; d = fminf(d, (len(q) - B[i][2] - brk(add(p, v3(i, 0, 0)), 11, 0.5f, 0.2f, 0.05f, 15, 0)) * 0.7f); }
  return d;
}
static void geyser_mat(V p, V n, M *m) {
  float x = p.x, y = p.y, f, age, r = hypotf(x, y); int lv; gterr(x, y, &f, &lv); float run = grun(x, y, &age), v = hypotf(x, y * 1.12f), a = fbm(v3(x * 3, y * 3, 2), 4), g = fbm(v3(x * 22, y * 22, 3), 3), ed = 1 - r / gout(x, y);
  V c = mxv(hex(0x968b78), hex(0xcabfa9), sm(-0.4f, 0.45f, a)); c = mxv(c, hex(0xd8cfbd), 0.55f * sm(0.75f, 0.25f, r)); c = mxv(c, hex(0x7a6f5f), 0.55f * sm(0.05f, 0.5f, -g + 0.4f * a)); c = mul(c, 1 + 0.22f * g);
  c = mxv(c, hex(0x96754c), 0.45f * sm(0.0f, 0.5f, n3(x * 1.7f, y * 1.7f, 20) + 0.4f * g) * sm(0.3f, 0.7f, r));      /* old iron stain */
  c = mul(c, 1 - 0.13f * sm(0.97f, 0.72f, n.z) * (r > 0.55f ? 1 : 0.8f) * (0.6f + 0.8f * fabsf(n3(atan2f(y, x) * 14, r * 2, 29))));  /* the risers, a little darker and streaked */
  /* mats of living colour where the warm water runs: pale by the vent, then ochre, rust, brown, drawn out along the flow */
  float an = atan2f(y, x), st = 0.55f + 0.9f * n3(an * 13, r * 2.4f, 21) + 0.6f * n3(an * 30, r * 5, 22) + 0.4f * g, t = cl(age * 1.25f + 0.30f * n3(x * 3, y * 3, 23), 0, 1);
  V mt = mxv(mxv(hex(0xb0954c), hex(0x8a5f30), sm(0.24f, 0.56f, t)), hex(0x54402c), sm(0.55f, 0.95f, t)); float ma = sm(0.05f, 0.95f, run) * cl(0.80f + 0.70f * (st - 0.5f), 0.15f, 1) * sm(0.24f, 0.48f, r); c = mxv(c, mt, 0.90f * ma); m->f0 = 0.035f * sm(0.2f, 0.7f, run); m->rough = 0.25f;
  /* pools held behind the rims: clear and blue-green, darker where deep, a stained edge */
  float pool = gpool(x, y, f, lv);
  if (pool > 0.01f) { float dp = sm(0.08f, 0.62f, pool); V w = mxv(hex(0x9a9c84), hex(0x2f5a5c), dp * (0.90f + 0.35f * a)); w = mxv(w, hex(0x1f4348), 0.7f * sm(0.75f, 1.0f, pool + 0.3f * a)); w = mxv(w, hex(0x86613a), 0.75f * (1 - sm(0.02f, 0.20f, pool))); c = mxv(c, w, 0.96f * sm(0.0f, 0.10f, pool)); c = mxv(c, hex(0xe9f0ec), 0.75f * sm(0.52f, 0.66f, n3(x * 9.f + 4, y * 26, 28)) * dp); if (pool > 0.2f) { m->f0 = 0.03f; m->rough = 0.10f; } }
  float vt = 1 - sm(0.095f, 0.165f, v + 0.02f * n3(x * 14, y * 14, 25)); c = mxv(c, hex(0x14181a), vt * 0.94f); c = mxv(c, hex(0x54616a), 0.35f * vt * sm(0.0f, -0.12f, p.z)); if (vt > 0.5f) { m->f0 = 0.03f; m->rough = 0.2f; }
  if (n.z < 0.97f && r > gout(x, y) * 0.98f) c = mxv(c, hex(0x9a8f7c), 0.6f);
  m->alb = c; m->a = lv < 0 && p.z < 0.02f ? 0 : sm(-0.01f, 0.05f, ed + 0.035f * g) ; if (r > gout(x, y) && p.z > 0.012f) m->a = 1; m->in = 0;
}
static V geyser_gnd(float x, float y, float *a, float *aux) { /* the crust and the stain it leaves on the ground about it */
  float age, run = grun(x, y, &age), r = hypotf(x, y), o = r - gout(x, y), g = fbm(v3(x * 7, y * 7, 31), 4), k = fbm(v3(x * 2.2f, y * 2.2f, 32), 3); *aux = 0;
  float pale = 0.62f * sm(0.34f, -0.04f, o + 0.50f * g + 0.25f * k + 0.08f * n3(x * 18, y * 18, 33)), t = cl(age * 1.15f + 0.22f * n3(x * 3, y * 3, 23), 0, 1), ma = 0.50f * run * cl(0.5f + 0.9f * g, 0, 1) * sm(0.50f, 0.02f, o); V mt = mxv(hex(0x7d532e), hex(0x46301f), sm(0.55f, 0.95f, t));
  float in = sm(1.56f, 1.22f, y + 0.12f * g) * sm(1.88f, 1.5f, fabsf(x) + 0.12f * g); pale *= in; ma *= in;   /* (all of it gone before the canvas ends) */
  *a = 1 - (1 - pale) * (1 - ma); return mxv(mul(hex(0xaea38f), 1 + 0.30f * g), mt, *a > 0.01f ? cl(ma / *a, 0, 1) : 0);
}

/* ------------------------------------------------------------------ 2: the Stone Forest, a pillar at a time */
/* PR: height, half width, how far its cap stands out, seed, lean, what kind (0 whole, 1 broken off short, 2 two on one foot).
   Red-brown sandstone in thin uneven beds, the soft ones cut back by the wind, split by upright joints; every edge broken, not rounded. */
#define PH PR[0]
#define PW PR[1]
#define PC PR[2]
#define PS ((int)PR[3])
#define PL PR[4]
#define PK ((int)PR[5])
static inline float pdip(V p) { return p.z + 0.07f * p.x - 0.04f * p.y + 0.014f * n3(p.x * 2.6f, p.y * 2.6f, PS); }  /* (the beds lie a little aslant) */
static float pdrum(float z, int *k) { float u = z / 0.235f + 0.30f * sinf(z * 7 + PS) + 100; *k = (int)floorf(u); return u - *k; }   /* the thick beds */
static float pthin(float z, int *k) { float u = z / 0.074f + 0.42f * sinf(z * 19 + PS * 1.7f) + 0.30f * sinf(z * 43 + PS) + 100; *k = (int)floorf(u); return u - *k; }   /* and the thin ones in them, ten or so to a tile up the face */
static float pplan(float x, float y, int s) { float d = 0; for (int i = 0; i < 7; i++) { float a = i * 0.8976f + 0.55f * h3(i, 1, s); d = fmaxf(d, (x * cosf(a) + y * sinf(a)) / (0.86f + 0.26f * h01(i, 2, s))); } return d; }   /* many-sided, no two sides alike */
static float pcol(V p, float H, float W, float C, float L, int s, int broken) {
  int k, k2; float zz = pdip(p), u = pdrum(zz, &k), v = pthin(zz, &k2), soft = h01(k, 7, s), t = cl(p.z / H, 0, 1.05f), x = p.x - L * p.z - 0.03f * n3(p.z * 1.3f, 1, s), y = p.y - 0.4f * L * p.z * h3(1, 1, s);
  float w = W * (1.18f - 0.36f * t + 0.13f * n3(p.z * 1.9f, 3, s)) + 0.030f * h3(k, 5, s) - (soft > 0.62f ? 0.050f : 0) - 0.045f * expf(-(p.z - 0.26f) * (p.z - 0.26f) / 0.012f) + 0.05f * sm(0.12f, 0.0f, p.z);
  float c = sm(H - 0.36f, H - 0.31f, p.z); w += C * c * (1 - 0.22f * sm(H - 0.10f, H, p.z)); w += (0.017f + 0.014f * soft) * h3(k2, 3, s) * (1 - 0.5f * c) - 0.016f * (1 - sm(0.0f, 0.14f, v) * sm(1.0f, 0.90f, v)) - 0.030f * (1 - sm(0, 0.10f, u) * sm(1, 0.93f, u)) * (0.4f + soft);
  float side = pplan(x + 0.014f * h3(k, 11, s), y + 0.014f * h3(k, 12, s), s + (k >> 1));   /* (the corners step at the bedding) */
  float r = brk(v3(p.x, p.y, p.z * 0.24f + 0.37f * h01(k, 8, s)), 3.7f, 0.24f, 0.13f, 0.14f, 43 + s, 0) + brk(v3(p.x, p.y, p.z * 2.1f), 9.5f, 0.30f, 0.16f, 0.05f, 44 + s, 0) * 0.75f + 0.009f * fbm(v3(p.x * 16, p.y * 16, p.z * 34), 3);
  r = fminf(r, 0.034f);
  float lam = n3(p.x * 2.1f + 3, p.y * 2.1f, s) * 2.0f + 0.9f * n3(p.x * 7, p.y * 7, s + 2), lf = floorf(lam), top = H + 0.030f * (lf + sm(0.0f, 0.5f, lam - lf)) + brk(v3(p.x, p.y, 0.7f), 2.9f, 0.10f, 0.05f, 0.08f, 49 + s, 0) - 0.10f * fmaxf(0, x) + 0.004f * fbm(v3(p.x * 22, p.y * 22, 3), 3);   /* (worn down in flakes, bed by bed) */
  if (broken) top = H - 0.55f * (x * 0.8f + y * 0.6f) + brk(v3(p.x, p.y, 0.3f), 4.2f, 0.50f, 0.42f, 0.06f, 47 + s, 0);
  return fmaxf(side - w - r, (p.z - top) * (broken ? 0.75f : 0.9f));
}
static float pdist(V p) { if (PK == 2) return fminf(pcol(add(p, v3(0.13f, 0.05f, 0)), PH, PW, PC, PL, PS, 0), pcol(add(p, v3(-0.19f, -0.10f, 0)), PH * 0.60f, PW * 0.92f, 0, 0.05f, PS, 1)); return pcol(p, PH, PW, PC, PL, PS, PK == 1); }
static float pbank(float x, float y) { float r = hypotf(x * 0.92f - 0.03f, y - 0.03f); return 0.13f * expf(-powf(fmaxf(0, r + 0.075f * n3(x * 3.1f, y * 3.1f, PS + 41)) / (PW + 0.10f + (PK == 2 ? 0.07f : 0)), 3.0f)) * (1 + 0.35f * n3(x * 5, y * 5, PS + 40)) - 0.014f + 0.004f * n3(x * 30, y * 30, PS); } /* sand banked round its foot */
static V ptalus(int i, float *s) { float a = 0.5f + PS * 2.4f + (i % 4) * 1.55f + 1.1f * h3(i, 1, PS), r = PW + 0.04f + 0.27f * powf(h01(i, 2, PS), 1.5f); *s = 0.012f + 0.040f * powf(h01(i, 3, PS), 3) + (i < 4 ? 0.022f + 0.034f * h01(i, 4, PS) : 0); return v3(r * cosf(a) + 0.02f, r * sinf(a) * 0.95f + 0.03f, *s * 0.25f + 0.02f); }
static float pillar_shape(V p) {
  float z = p.z, d = smin(pdist(p) * 0.66f, (z - pbank(p.x, p.y)) * 0.7f, 0.022f);
  if (PK == 1 && z < 0.5f) { V q = v3(p.x - 0.36f, p.y - 0.33f, p.z - 0.085f); if (dot(q, q) < 0.16f) { float a = 0.5f, l = q.x * cosf(a) + q.y * sinf(a), m = -q.x * sinf(a) + q.y * cosf(a), g = 0; for (int i = 0; i < 6; i++) { float b = i * 1.0472f + 0.4f * h3(i, 5, PS); g = fmaxf(g, m * cosf(b) + q.z * sinf(b)); } int k; pthin(l + 1, &k); d = fminf(d, (fmaxf(g - 0.120f - 0.012f * h3(k, 6, PS), fabsf(l) - 0.15f - 0.10f * m) - fminf(brk(p, 7, 0.22f, 0.08f, 0.05f, 48, 0), 0.02f)) * 0.62f); } }   /* (the piece that came off it) */
  if (z < 0.25f) for (int i = 0; i < 24; i++) { float sz; V b = ptalus(i, &sz), q = v3(p.x - b.x, p.y - b.y, p.z - b.z); if (dot(q, q) > 0.04f) continue; float t = i * 1.7f, ct = cosf(t), st = sinf(t), tl = 0.5f * h3(i, 6, PS); q = v3(q.x * ct + q.y * st, -q.x * st + q.y * ct, q.z); q = v3(q.x * cosf(tl) - q.z * sinf(tl), q.y, q.x * sinf(tl) + q.z * cosf(tl)); V e = v3(fabsf(q.x) * (0.62f + 0.3f * h01(i, 7, PS)), fabsf(q.y), fabsf(q.z) * 1.7f); d = fminf(d, (fmaxf(fmaxf(e.x + 0.35f * e.y, e.y + 0.22f * e.z), e.z + 0.15f * e.x) - sz - brk(p, 17, 0.35f, 0.12f, 0.05f, 45, 0)) * 0.62f); }   /* flat pieces, no two groups alike */
  return d;
}
static void pillar_mat(V p, V n, M *m) {
  static const unsigned B[6] = {0x98492c, 0x733623, 0xac613c, 0x84422b, 0xb88a61, 0x5a2c20}; int k, k2; float zz = pdip(p) + 0.006f * n3(p.x * 9, p.y * 9, 1), u = pdrum(zz, &k), v = pthin(zz, &k2), a = fbm(mul(p, 5), 4), g = fbm(mul(p, 34), 3), cr = 0; brk(v3(p.x, p.y, p.z * 0.24f + 0.37f * h01(k, 8, PS)), 3.7f, 0.3f, 0.1f, 0.1f, 43 + PS, &cr);
  float flat = sm(0.55f, 0.85f, n.z); V c = mxv(hex(B[(int)(h01(k, 9, PS) * 5.99f)]), hex(B[(int)(h01(k2, 10, PS) * 5.99f)]), 0.55f);   /* each thin bed its own colour, near its thick one's */
  c = mul(c, 1 + 0.30f * h3(k2, 12, PS)); c = mul(c, 1 + 0.24f * a + 0.34f * g + 0.24f * n3(p.x * 3, p.y * 3, p.z * 62));
  c = mul(c, 1 - (0.50f * (1 - sm(0.0f, 0.20f, v)) + 0.35f * (1 - sm(0, 0.10f, u))) * (1 - flat)); c = mul(c, 1 - 0.55f * cr);
  float an = atan2f(p.y - 0.4f * PL * p.z, p.x - PL * p.z), streak = sm(0.02f, 0.38f, n3(an * 6, p.z * 0.6f, 50 + PS) + 0.55f * n3(an * 17, p.z * 1.3f, 51)) * sm(0.55f, 0.1f, fabsf(n.z)); c = mxv(c, hex(0x2f1d17), 0.62f * streak * sm(0.12f, 0.45f, p.z / PH)); /* desert varnish */
  c = mxv(c, hex(0x9d7048), sm(0.50f, 0.88f, n.z + 0.30f * g + 0.25f * a) * 0.62f);   /* dust on the ledges */
  float bank = pbank(p.x, p.y), sand = sm(0.030f, 0.004f, p.z - bank); c = mxv(c, mul(hex(0x8e6240), 1 + 0.22f * g + 0.22f * a), sand);
  m->alb = c; m->f0 = 0; float r = hypotf(p.x * 0.92f - 0.03f, p.y - 0.03f); m->a = sand > 0.5f ? sm(PW + 0.21f, PW + 0.01f, r + 0.10f * n3(p.x * 4, p.y * 4, 60) + 0.05f * n3(p.x * 13, p.y * 13, 61)) : 1;
}
static V pillar_gnd(float x, float y, float *a, float *aux) { /* red grit fallen from it (what is see-through kept smooth: its grain would cost more bytes than all the rock) */
  float r = hypotf(x * 0.95f, y), g = fbm(v3(x * 8, y * 8, PS), 4); *aux = 0; *a = 0.58f * sm(0.66f, 0.22f, r + 0.17f * n3(x * 3, y * 3, PS) + 0.10f * n3(x * 7, y * 7, PS + 4)); return mul(mxv(hex(0x8c5a3a), hex(0x5a3424), 0.8f * sm(0.30f, 0.44f, n3(x * 26, y * 26, PS + 3))), 1 + 0.35f * g);
}

/* ------------------------------------------------------------------ 3: the Ring Shard Spire */
/* A shard of a broken moon, standing where it struck: scorched outside, pale where it has split, the ground heaved up round it in slabs, violet crystal in its cracks and round its foot. */
typedef struct { V b, d, u, v; float l, r, t; } Xt; static Xt XT[256]; static int NX;   /* (t: how steep its point is; steep: broken off) */
static void xt(V b, V d, float l, float r) { if (NX >= 256) return; Xt *c = &XT[NX++]; c->b = b; c->d = d = nrm(d); c->l = l; c->r = r; c->t = h01(NX, 3, 88) < 0.16f ? 1.3f : 0.34f + 0.20f * h01(NX, 4, 88); float a = NX * 1.3f; V t = nrm(cross(d, v3(cosf(a), sinf(a), 0.3f))); c->u = t; c->v = cross(d, t); }
static inline V axis(float z) { return v3(-0.10f + 0.165f * z, -0.22f - 0.055f * z, z); }                   /* its middle at height z: it leans */
static const float SF[8][3] = {{0.98f, 0.74f, 0.96f}, {2.52f, 0.88f, 1.00f}, {3.45f, 0.74f, 0.98f}, {4.45f, 0.62f, 1.03f}, {5.45f, 0.66f, 0.97f}, {0.12f, 0.62f, 0.90f}, {1.76f, 0.84f, 0.80f}, {3.0f, 0.86f, 0.62f}}; /* its faces: which way, how far out at the foot, how high it goes: the sun is on the ones to the left, those to the right are dark */
#define SH 4.30f
static float faces(V p, int *which) { V m = axis(p.z); float x = p.x - m.x, y = p.y - m.y, d = -9; for (int i = 0; i < 8; i++) { float s = cl(p.z / (SH * SF[i][2]), 0, 1.4f), e = x * cosf(SF[i][0]) + y * sinf(SF[i][0]) - SF[i][1] * (1 - 0.72f * s - 0.28f * s * s * s) - 0.06f * n3(p.z * 1.6f, i * 7.f, 70); if (e > d) { d = e; if (which) *which = i; } } return d; }
static float sliver(V p, V b, V a, float h, float w, float t) { V q = add(p, mul(b, -1)); float z = dot(q, a = nrm(a)); V r = add(q, mul(a, -z)); float s = cl(z / h, 0, 1.3f), d = -9; for (int i = 0; i < 5; i++) { float g = t + i * 1.2566f + 0.3f * h3(i, (int)(t * 9), 71); d = fmaxf(d, r.x * cosf(g) + r.y * sinf(g) - w * (0.8f + 0.4f * h01(i, (int)(t * 7), 72)) * (1 - s * (0.6f + 0.4f * s))); } return d; }
/* Crystal grown out of the rock at o: one or two great ones and a crowd of lesser ones round them, out along n and up, fanned to both sides (as we see
   them: what points straight at us shows no length), strewn along the crack t; sz: the greatest one's length. */
static void druse(V o, V n, V t, float sz, int c, Rn *r) {
  for (int i = 0; i < c; i++) {
    float q = i > 1 ? powf(rn(r), 1.6f) : i ? 0.8f : 1, l = sz * (i ? 0.20f + 0.62f * q : 1), w = sz * (i ? 0.024f + 0.090f * rn(r) * rn(r) + 0.030f * q : 0.115f) + 0.008f, along = i ? rn(r) + rn(r) - 1 : 0, side = i ? (i & 1 ? 1 : -1) * (0.12f + 1.05f * rn(r) * (1.1f - 0.5f * q)) : 0.10f;
    V b = add(o, add(mul(t, along * 0.42f * sz), v3((i ? side * 0.16f + 0.10f * (rn(r) - 0.5f) : 0) * sz, 0, 0))); xt(add(b, mul(n, 0.02f - 0.05f * (1 - q) * sz)), v3(0.35f * n.x + side, 0.45f * n.y - 0.18f + 0.35f * (rn(r) - 0.35f), 1.0f - 0.45f * fabsf(side) * rn(r)), l, w);
  }
}
static V onface(float a, float z) { V m = axis(z), o = v3(cosf(a), sinf(a), 0); float w = 0.2f; for (; w < 1.3f; w += 0.01f) if (faces(add(m, mul(o, w)), 0) > -0.03f) break; return add(m, mul(o, w - 0.02f)); }
static void spire_init(void) {
  NX = 0; Rn r = {90127u}; for (int i = 0; i < 9; i++) rn(&r);
  /* out of a crack in the faces toward us, in uneven crusts with bare rock between, large below and small above; two shorter seams. z, angle, size, how many */
  static const float D[][4] = {{0.10f, 2.14f, 0.86f, 18}, {0.50f, 2.04f, 0.66f, 13}, {0.92f, 1.92f, 0.30f, 6}, {1.24f, 1.88f, 0.76f, 17}, {1.62f, 1.78f, 0.42f, 8}, {2.20f, 1.72f, 0.50f, 11}, {2.84f, 1.64f, 0.30f, 7}, {0.26f, 0.92f, 0.60f, 9}, {0.78f, 1.06f, 0.26f, 5}, {1.06f, 2.96f, 0.46f, 7}, {1.62f, 2.80f, 0.26f, 5}};
  for (int k = 0; k < 11; k++) { float a = D[k][1]; V o = onface(a, D[k][0]), up = sub(onface(a - 0.10f, D[k][0] + 0.25f), o); druse(o, v3(cosf(a), sinf(a) * 0.9f, 0.1f), nrm(up), D[k][2], (int)D[k][3], &r); }
  /* grains of it along the crack */
  for (int i = 0; i < 60; i++) { float f = rn(&r), z = 0.12f + 2.95f * f, a = 2.12f - 0.52f * f + 0.10f * (rn(&r) - 0.5f); if (n3(z * 2.3f, 4, 89) < -0.12f) continue; V o = onface(a, z); float q = rn(&r); q *= q; xt(o, v3(1.7f * (rn(&r) - 0.5f), 0.3f * rn(&r), 0.6f + rn(&r)), 0.06f + 0.17f * q, 0.011f + 0.022f * q); }
  /* and where it has spilled round the foot: against the rock and among the slabs, half buried, broken */
  static const float F[][4] = {{-0.92f, 0.56f, 0.62f, 11}, {0.20f, 0.86f, 0.54f, 11}, {1.04f, 0.40f, 0.50f, 9}, {-1.12f, -0.14f, 0.38f, 6}, {-0.42f, 0.98f, 0.30f, 6}, {0.68f, 0.90f, 0.26f, 5}};
  for (int k = 0; k < 6; k++) { float l = hypotf(F[k][0], F[k][1]); V o = v3(F[k][0], F[k][1], 0.06f); druse(o, v3(F[k][0] / l * 0.8f, F[k][1] / l * 0.8f, 0), v3(-F[k][1] / l, F[k][0] / l, 0), F[k][2], (int)F[k][3], &r); }
}
static float crystals(V p, int *id) { float d = 9; for (int i = 0; i < NX; i++) { const Xt *c = &XT[i]; V q = sub(p, c->b); float h = dot(q, c->d), R = c->l * 0.5f + c->r + 0.05f; { float e = dot(q, q) - 2 * h * c->l * 0.5f + c->l * c->l * 0.25f; if (e > (R + d) * (R + d)) continue; } float x = dot(q, c->u), y = dot(q, c->v), k = c->r * (1 - 0.16f * h / c->l), w = fmaxf(fabsf(x), fmaxf(fabsf(0.5f * x + 0.866f * y), fabsf(0.5f * x - 0.866f * y) * 1.12f)), e = fmaxf(fmaxf(w - k * 0.96f, 0.90f * w + c->t * (h - c->l + 0.12f * x * (c->t > 1))), -h - 0.12f); if (e < d) { d = e; *id = i; } } return d; }
static float sbank(float x, float y) { float r = hypotf(x, y * 1.04f + 0.05f), a = 0.13f * n3(x * 1.3f, y * 1.3f, 73); return 0.20f * expf(-powf(fabsf(r - 0.92f + a) / 0.36f, 2.2f)) * (1 + 0.6f * n3(x * 3, y * 3, 74)) + 0.030f * n3(x * 7, y * 7, 75) * sm(1.6f, 1.2f, r) + 0.010f * n3(x * 24, y * 24, 76) - 0.030f * sm(1.0f, 1.5f, r); }
static float slabs(V p) { float d = 9; if (p.z > 0.75f) return p.z - 0.6f; for (int i = 0; i < 26; i++) { float a = i * 2.39996f + 0.4f * h3(i, 1, 77), r = 0.86f + 0.52f * h01(i, 2, 77), s = 0.10f + 0.17f * h01(i, 3, 77) * h01(i, 4, 77) + 0.03f; V b = v3(r * cosf(a), r * sinf(a) - 0.05f, 0.10f - 0.08f * (r - 0.86f)), q = sub(p, b); if (dot(q, q) > (d + 0.45f) * (d + 0.45f)) continue; float c = cosf(a), t = sinf(a), u = q.x * c + q.y * t, v = -q.x * t + q.y * c, k = 0.45f + 0.55f * h01(i, 5, 77), ck = cosf(k), sk = sinf(k), U = u * ck - q.z * sk, Z = u * sk + q.z * ck, y = 0.6f * h3(i, 6, 77); float U2 = U * cosf(y) + v * sinf(y), V2 = -U * sinf(y) + v * cosf(y); d = fminf(d, fmaxf(fmaxf(fabsf(U2) + 0.22f * V2 - s, fabsf(V2) - 0.18f * U2 - s * 0.85f), fabsf(Z) - 0.045f - 0.03f * h01(i, 7, 77))); } return d; }
static float srock(V p) {
  float f = faces(p, 0), d = f; if (d > 0.9f) return d - 0.2f; V w = add(p, mul(v3(n3(p.x * 1.4f, p.y * 1.4f, p.z * 1.4f), n3(p.x * 1.4f + 9, p.y * 1.4f, p.z * 1.4f), 0), 0.12f)); float up = sm(0.2f, 1.2f, p.z), r = brk(v3(w.x, w.y, w.z * 0.55f), 1.25f, 0.22f, 0.12f, 0.035f, 78, 0) + brk(v3(w.x, w.y, w.z * 0.8f), 3.6f, 0.26f, 0.08f, 0.035f, 79, 0) * 0.9f + brk(p, 10, 0.24f, 0.06f, 0.03f, 80, 0) * 0.8f + 0.007f * fbm(mul(p, 20), 3); r *= 1 - 0.92f * sm(2.5f, 3.4f, p.z);
  d = fmaxf(d - r, f - 0.055f); float e = fminf(sliver(p, v3(0.60f, 0.10f, 0), v3(0.40f, 0.10f, 1), 1.55f, 0.36f, 0.3f), sliver(p, v3(-0.74f, 0.06f, 0), v3(-0.42f, 0.10f, 1), 1.05f, 0.33f, 1.1f)); (void)up; return fminf(d, e - r) * 0.62f;
}
static float spire_shape(V p) { int k; float d = srock(p); d = fminf(d, (slabs(p) - (p.z < 0.8f ? brk(p, 6, 0.3f, 0.1f, 0.05f, 81, 0) : 0)) * 0.8f); d = smin(d, (p.z - sbank(p.x, p.y)) * 0.7f, 0.03f); return fminf(d, crystals(p, &k)); }
static void spire_mat(V p, V n, M *m) {
  int id = 0; float dc = crystals(p, &id), g = fbm(mul(p, 24), 3), a = fbm(mul(p, 2.6f), 4), r = hypotf(p.x, p.y);
  if (dc < 0.006f) { /* six flat faces and a point, each face its own light, bright along the edges between them; deep violet where they are thick, paler to the tip */
    const Xt *c = &XT[id]; V q = sub(p, c->b); float hh = dot(q, c->d), h = cl(hh / c->l, 0, 1), x = dot(q, c->u), y = dot(q, c->v), e[3] = {x, 0.5f * x + 0.866f * y, (0.5f * x - 0.866f * y) * 1.12f}; int f = 0; for (int i = 1; i < 3; i++) if (fabsf(e[i]) > fabsf(e[f])) f = i; float w1 = fabsf(e[f]), w2 = 0; for (int i = 0; i < 3; i++) if (i != f) w2 = fmaxf(w2, fabsf(e[i])); f = f * 2 + (e[f] > 0);
    float R0 = c->r * (1 - 0.16f * h) * 0.96f, tip = 0.90f * w1 + c->t * (hh - c->l), edge = fmaxf(1 - sm(0.0f, 0.13f, (w1 - w2) / c->r), 1 - sm(0.0f, 0.10f, fabsf(tip - (w1 - R0)) / c->r)); int top = tip > w1 - R0;
    float own = h01(id * 13 + f, 1 + top, 82), toward = 0.5f + 0.5f * dot(n, nrm(v3(-0.55f, -0.35f, 0.75f))), lum = cl(0.10f + 0.55f * own * own + 0.55f * toward * toward + 0.22f * top - 0.10f, 0, 1), st = n3(id * 3.1f + w2 / c->r * 5 * (e[0] > 0 ? 1 : -1), h * 1.2f, 90);
    V k = mxv(mxv(hex(0x22124f), hex(0x6340c4), sm(0.0f, 0.52f, lum)), hex(0xb39bf4), sm(0.45f, 1.0f, lum)); k = mul(k, (0.42f + 0.58f * sm(-0.05f, 0.45f, h)) * (1 + 0.30f * st)); k = mxv(k, hex(0xd8ccfb), 0.62f * edge * sm(0.02f, 0.3f, h) * (0.45f + 0.55f * toward));
    m->alb = k; m->f0 = 0.05f; m->rough = 0.12f; m->thin = 0.05f; m->tcol = v3(0.34f, 0.22f, 1.0f); m->a = 1;
    m->emit = add(mul(mxv(v3(0.17f, 0.07f, 0.80f), v3(0.62f, 0.42f, 1.10f), lum * (0.35f + 0.65f * h)), (0.10f + 1.15f * lum * lum) * (0.40f + 0.75f * h)), mul(v3(0.75f, 0.62f, 1.0f), 0.55f * edge * sm(0.05f, 0.4f, h))); return; }
  float rk = srock(p), bk = p.z - sbank(p.x, p.y), cr = 0; { V w = add(p, mul(v3(n3(p.x * 1.4f, p.y * 1.4f, p.z * 1.4f), n3(p.x * 1.4f + 9, p.y * 1.4f, p.z * 1.4f), 0), 0.12f)); brk(v3(w.x, w.y, w.z * 0.8f), 3.6f, 0.3f, 0.1f, 0.1f, 79, &cr); } V c;
  if (rk < 0.012f) { /* moon rock: pale and speckled where it has split, a burnt crust where it has not */
    float cl1 = n3(p.x * 8, p.y * 8, p.z * 8), cl2 = n3(p.x * 19, p.y * 19, p.z * 19); c = mxv(hex(0x827b73), hex(0xaaa297), sm(-0.4f, 0.4f, a)); c = mxv(c, hex(0xc9c2b7), 0.50f * sm(0.35f, 0.5f, cl1) + 0.35f * sm(0.42f, 0.55f, cl2)); c = mxv(c, hex(0x5b5651), 0.45f * sm(0.38f, 0.52f, -cl1)); c = mul(c, 1 + 0.25f * g);
    float bu = sm(0.10f, 0.24f, fbm(v3(p.x * 1.4f + 4, p.y * 1.4f, p.z * 0.7f), 4) + 0.07f * (p.z - 2.2f) - 0.05f * n.y); c = mxv(c, mul(mxv(hex(0x2a2523), hex(0x453a34), sm(-0.3f, 0.4f, a + g)), 1), 0.86f * bu); m->f0 = 0.035f * bu; m->rough = 0.45f; c = mul(c, 1 - 0.30f * cr); c = mxv(c, hex(0x5a5148), 0.5f * sm(0.35f, 0.05f, p.z)); }
  else { c = mxv(hex(0x312c2a), hex(0x57504a), sm(-0.4f, 0.45f, a + 0.6f * g)); float ash = sm(0.03f, 0.0f, bk); c = mxv(c, mul(hex(0x4a433d), 1 + 0.3f * g + 0.2f * a), 0.8f * ash); c = mxv(c, hex(0x8a837b), 0.45f * sm(0.25f, 0.45f, n3(p.x * 21, p.y * 21, p.z * 21)) * sm(1.5f, 0.7f, r)); if (bk < 0.02f) m->a = sm(1.44f, 0.86f, r + 0.26f * n3(p.x * 3, p.y * 3, 83) + 0.10f * n3(p.x * 11, p.y * 11, 84)); else m->a = 1; }
  if (rk < 0.012f) m->a = 1;
  float near = 9; for (int i = 0; i < NX; i++) { V q = sub(p, XT[i].b); near = fminf(near, dot(q, q)); } c = mxv(c, hex(0x54429a), 0.45f * expf(-near / 0.012f)); m->alb = c;
}
static V spire_gnd(float x, float y, float *a, float *aux) { /* ash and pale grit thrown out from it, in rays */
  float r = hypotf(x, y), t = atan2f(y, x), g = fbm(v3(x * 7, y * 7, 85), 4), ray = 0.5f + 0.9f * n3(cosf(t) * 5, sinf(t) * 5, 86); *aux = 0; float d = 0.62f * sm(1.75f, 1.0f, r + 0.4f * g), p = 0.5f * sm(0.40f, 0.55f, n3(x * 24, y * 24, 87) + 0.15f * ray - 0.45f * sm(1.1f, 2.3f, r)); p *= sm(1.95f, 1.45f, r); *a = cl(d + p, 0, 0.8f); return mxv(mul(hex(0x3d3733), 1 + 0.3f * g), hex(0x837b72), *a > 0.01f ? cl(p / *a, 0, 1) : 0);
}

/* ------------------------------------------------------------------ which */
static float shape(V p) { switch (SC) { case 0: return falls_shape(p); case 1: return geyser_shape(p); case 2: return pillar_shape(p); case 3: return spire_shape(p); } return 9; }
static void mat(V p, V n, M *m) { switch (SC) { case 0: falls_mat(p, n, m); break; case 1: geyser_mat(p, n, m); break; case 2: pillar_mat(p, n, m); break; case 3: spire_mat(p, n, m); break; } }
static V gnd(float x, float y, float *a, float *aux) { *a = 0; *aux = 0; switch (SC) { case 0: return falls_gnd(x, y, a, aux); case 1: return geyser_gnd(x, y, a, aux); case 2: return pillar_gnd(x, y, a, aux); case 3: return spire_gnd(x, y, a, aux); } return GCOL; }
static void prepare(void) { if (SC == 3) spire_init(); }

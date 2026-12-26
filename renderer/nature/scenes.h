/* The shapes and stuff of each landmark (trace.c): its solid, its matter, what it lays on the ground. */

/* Beds of rock, one on another: which bed a height is in, and how far up it (0 to 1). Their thickness varies. */
static float bed(float z, float th, int s, int *k) { float u = z / th + 0.38f * sinf(z * 5.1f / th * 0.31f + s) + 100; int i = (int)floorf(u); *k = i; return u - i; }

/* ------------------------------------------------------------------ 0: the Long Falls */
#define FH 1.62f
static inline float fmid(float z) { return 0.03f + 0.045f * sinf(z * 2.6f + 0.6f); }                       /* the middle of the main fall at height z */
static inline float fhalf(float z) { float t = 1 - cl(z / FH, 0, 1); return 0.33f + 0.14f * t + 0.10f * sm(0.52f, 0.60f, t) + 0.05f * n3(z * 3, 2, 8); }
/* How much water is at (x, z) of the face: the broad mass, and the threads it breaks into */
static float fwater(float x, float z, float *broad) {
  float t = 1 - cl(z / FH, 0, 1), c = fmid(z), hw = fhalf(z), e = (x - c) / hw, w = 0.05f * n3(x * 6, z * 1.2f, 3);
  float m = 1 - sm(0.72f, 1.06f, fabsf(e + 0.16f * n3(x * 9, z * 2.2f, 1))), q = x + 0.03f * n3(x * 3, z * 2.5f, 7) + w;
  /* three side threads, thinner, off other notches of the lip */
  int kb; float ub = bed(z, 0.27f, 5, &kb), j1 = 0.055f * h3(kb, 1, 81), j2 = 0.05f * h3(kb, 2, 81), j3 = 0.03f * h3(kb, 3, 81), sp = 1 + 0.8f * sm(0.35f, 0.0f, ub), rag = 0.022f * n3(x * 20, z * 4, 82); /* (each bed of rock sends them a little aside, and they spread where they strike it) */
  float s1 = 1 - sm(0.02f, (0.055f + 0.05f * t) * sp, fabsf(x + 0.87f + j1 + rag)), s2 = (1 - sm(0.012f, (0.034f + 0.05f * t) * sp, fabsf(x - 0.81f - j2 + rag))) * sm(1.35f, 1.22f, z), s3 = (1 - sm(0.008f, (0.028f + 0.03f * t) * sp, fabsf(x + 0.60f - 0.04f * t + j3 + rag))) * sm(1.18f, 1.05f, z) * 0.85f;
  float side = fmaxf(s1, fmaxf(s2, s3)); *broad = fmaxf(m, side * 0.7f);
  float th = 0.55f * n3(q * 15, z * 1.5f, 11) + 0.42f * n3(q * 34, z * 2.6f, 12) + 0.28f * n3(q * 70, z * 5, 13), gap = 0.40f * n3(q * 7, z * 0.9f + 3, 14);
  float body = m * cl(0.66f + 1.25f * th + 1.05f * gap - 0.30f * e * e + 0.35f * sm(0.80f, 1.0f, t) + 0.45f * sm(0.10f, 0.0f, t), 0, 1), thr = side * cl(0.62f + 1.5f * th + 0.5f * n3(x * 5, z * 5, 83), 0, 1);
  return fmaxf(sm(0.10f, 0.85f, body), sm(0.15f, 0.8f, thr) * 0.92f);
}
static inline float fchan(float y) { return 0.03f + 0.17f * sinf((y + 0.25f) * 3.1f) + 0.05f * sinf(y * 9); }     /* the stream on top, how it winds */
static float ftop(float x, float y, float *ch) {
  float s = fabsf(x + 0.05f + 0.07f * n3(x * 2, y * 2, 21)), H = FH * (1 - 0.30f * sm(0.72f, 0.98f, s) - 0.34f * sm(1.10f, 1.24f, s) - 0.42f * sm(1.34f, 1.50f, s) - 0.3f * sm(1.5f, 1.62f, s)) + 0.09f * n3(x * 1.9f, y * 1.9f, 22) + 0.10f * cl(-y - 0.4f, 0, 1);
  float d = (x - fchan(y)) / (0.20f + 0.05f * n3(y * 4, 0, 23)); *ch = expf(-d * d * d * d); return H - 0.17f * expf(-d * d);
}
static float fface(float x, float z) {
  float s = fabsf(x), y = 0.03f + 0.09f * n3(x * 1.3f, 0.4f, 24) - 0.30f * (z / FH) - 0.20f * expf(-x * x / 0.24f) + 0.10f * expf(-(s - 0.95f) * (s - 0.95f) / 0.05f) - 0.30f * sm(1.05f, 1.6f, s);
  int k; float u = bed(z + 0.05f * n3(x * 1.4f, 0, 25), 0.23f, 3, &k); int b = (int)floorf(x * (1.6f + 0.8f * h01(k, 7, 1)) + 5 * h01(k, 8, 2)); y += 0.10f * h3(k, 1, 4) * 0.6f + 0.07f * h3(k, b, 5) - 0.05f * sm(0.86f, 1, u); /* beds and the blocks in them */
  float t = 1 - cl(z / FH, 0, 1); y += 0.13f * expf(-(t - 0.60f) * (t - 0.60f) / 0.006f) * expf(-(x - 0.12f) * (x - 0.12f) / 0.10f); /* the ledge the water breaks on */
  return y;
}
static const float FB[][4] = {{-0.62f, 0.17f, 0.17f, 1}, {-0.34f, 0.27f, 0.11f, 2}, {0.60f, 0.21f, 0.19f, 3}, {0.33f, 0.34f, 0.09f, 4}, {-1.02f, 0.16f, 0.20f, 5}, {1.02f, 0.18f, 0.22f, 6}, {-1.33f, 0.06f, 0.19f, 7}, {1.34f, 0.02f, 0.18f, 8}, {-0.86f, 0.36f, 0.10f, 9}, {0.84f, 0.42f, 0.10f, 10}, {-1.46f, -0.02f, 0.12f, 11}, {1.47f, 0.10f, 0.10f, 12}, {0.06f, 0.33f, 0.07f, 13}, {-1.20f, 0.30f, 0.08f, 14}, {1.26f, 0.32f, 0.10f, 15}};
static float falls_shape(V p) {
  V w = add(p, mul(v3(n3(p.x * 2.4f, p.y * 2.4f, p.z * 2.4f), n3(p.x * 2.4f + 9, p.y * 2.4f, p.z * 2.4f), n3(p.x * 2.4f, p.y * 2.4f + 9, p.z * 2.4f)), 0.06f));
  float ch, H = ftop(p.x, p.y, &ch), wt = 0, br = 0; if (p.y > -0.75f) wt = fwater(p.x, p.z, &br);
  float r = brk(v3(w.x, w.y, w.z * 1.3f), 2.1f, 0.34f, 0.16f, 0.10f, 31, 0) + brk(w, 5.2f, 0.36f, 0.14f, 0.09f, 32, 0) + brk(p, 13, 0.30f, 0.10f, 0.06f, 33, 0) + 0.012f * fbm(mul(p, 14), 3);
  float calm = 1 - 0.85f * fmaxf(ch * sm(0.2f, -0.1f, p.y - fface(p.x, FH)), br); r *= calm;
  float fy = fface(p.x, p.z), t = 1 - cl(p.z / FH, 0, 1); fy = mx(fy, -0.40f + 0.36f * sqrtf(t) + 0.02f, 0.75f * br * sm(0.03f, 0.2f, 1.2f * br)); fy += 0.035f * wt + 0.02f * br * n3(p.x * 14, p.z * 2, 34);
  float d = smax((p.y - fy) * 0.9f, (p.z - H) * 0.9f, 0.10f) - r;
  for (int i = 0; i < (int)(sizeof FB / sizeof FB[0]); i++) { const float *b = FB[i]; V q = v3(p.x - b[0], p.y - b[1], p.z - b[2] * 0.25f); if (dot(q, q) > 0.3f) { continue; } q.z *= 1.25f; float a = 2.1f * b[3], c = cosf(a), s = sinf(a); q = v3(q.x * c + q.y * s, (-q.x * s + q.y * c) * 1.25f, q.z); float o = len(q) - b[2] * 1.08f; V e = v3(fabsf(q.x), fabsf(q.y), fabsf(q.z)); o = fmaxf(o, fmaxf(e.x + 0.4f * e.y, fmaxf(e.y + 0.3f * e.z, e.z + 0.25f * e.x)) - b[2] * 0.90f); o -= brk(add(p, v3(b[3], 0, 0)), 4.6f, 0.42f, 0.16f, 0.06f, 35, 0) * 0.8f + brk(p, 12, 0.3f, 0.1f, 0.05f, 36, 0) * 0.7f + 0.006f * fbm(mul(p, 22), 2); d = fminf(d, o * 0.85f); }
  if (p.z < 0.35f && p.y < 0.6f && p.y > -0.2f) { float ex = fmaxf(0, fabsf(p.x - 0.04f) - 0.34f) / 0.16f, ey = (p.y - 0.10f) / 0.16f, b = 0.15f * expf(-ex * ex - ey * ey), b2 = 0.09f * expf(-(p.x + 0.88f) * (p.x + 0.88f) / 0.006f - (p.y - 0.10f) * (p.y - 0.10f) / 0.008f); b = fmaxf(b, b2); if (b > 0.004f) d = smin(d, (p.z - b * (1 + 0.8f * n3(p.x * 9, p.y * 9, 71) + 0.6f * n3(p.x * 21, p.y * 21, 72)) + 0.012f) * 0.6f, 0.04f); }
  return d * 0.8f;
}
static float froth(V p) { float ex = fmaxf(0, fabsf(p.x - 0.04f) - 0.40f) / 0.16f, ey = (p.y - 0.12f) / 0.20f; return cl(1.5f * expf(-ex * ex - ey * ey) * sm(0.30f, 0.12f, p.z) + 1.4f * expf(-(p.x + 0.88f) * (p.x + 0.88f) / 0.009f - (p.y - 0.10f) * (p.y - 0.10f) / 0.012f) * sm(0.2f, 0.08f, p.z), 0, 1); }
static void falls_mat(V p, V n, M *m) {
  float ch, H = ftop(p.x, p.y, &ch), br = 0, wt = p.y > -0.75f ? fwater(p.x, p.z, &br) : 0, cr = 0; int k; float lip = fface(p.x, p.z); int onface = p.y > fface(0, FH) - 0.12f && p.z < H - 0.06f && p.y < 0.12f; (void)lip;
  bed(p.z + 0.05f * n3(p.x * 1.4f, 0, 25), 0.23f, 3, &k); brk(p, 5.2f, 0.3f, 0.1f, 0.1f, 32, &cr);
  float a = fbm(mul(p, 3.1f), 4), g = fbm(mul(p, 26), 3); V c = mxv(hex(0x565a56), hex(0x86877d), sm(-0.35f, 0.4f, a + 0.35f * h3(k, 3, 9))); c = mul(c, 1 + 0.35f * g); c = mxv(c, hex(0x3c3f3b), 0.55f * cr); c = mxv(c, hex(0x8c7a5a), 0.25f * sm(0.1f, 0.5f, n3(p.x * 2.2f, p.y * 2, p.z * 4 + 3)));
  float lich = sm(0.30f, 0.42f, fbm(mul(p, 9), 3)); c = mxv(c, hex(0xa9ab98), 0.45f * lich);
  float near = fmaxf(expf(-fmaxf(0, fabsf(p.x - 0.03f) - fhalf(p.z)) * 5.5f), expf(-fabsf(p.x + 0.86f) * 9)), wet = cl(near * 0.95f + 0.35f * sm(0.4f, 0.05f, p.z) + ch * 0.6f, 0, 1); 
  float ms = sm(-0.05f, 0.35f, fbm(v3(p.x * 2.6f, p.y * 2.6f, p.z * 2.6f + 4), 4) + 0.55f * (n.z - 0.55f) + 0.22f * cr + 0.10f * near) * (1 - ch) * sm(0.10f, 0.30f, p.z); V moss = mul(mxv(hex(0x2f4220), hex(0x5d7637), sm(-0.4f, 0.4f, fbm(mul(p, 17), 3) + 0.2f * n.z)), 0.9f);
  c = mul(c, 1 - 0.58f * wet); c = mxv(c, moss, 0.88f * ms); m->f0 = 0.05f * wet * (1 - 0.7f * ms); m->rough = 0.28f;
  /* the water: white where it is broken, grey-green glass where it slides over the lip */
  float t = 1 - cl(p.z / FH, 0, 1), w = 0;
  if (onface || p.z < H - 0.02f) w = wt * sm(0.25f, 0.02f, p.y - fmaxf(lip, -0.40f + 0.36f * sqrtf(t))) ;
  if (p.y > 0.14f) w *= 0; m->aux = fmaxf(w, 0); w = fmaxf(w, froth(p) * (0.75f + 0.5f * n3(p.x * 12, p.y * 12, p.z * 12))); float s = ch * sm(-0.98f, -0.80f, p.y + 0.12f * n3(p.x * 5, p.y * 3, 6)) * (p.z > H - 0.30f && n.z > 0.2f ? 1 : 0);
  float rush = cl(0.42f + 0.9f * n3(p.x * 16, p.y * 3.4f, 41) + 0.7f * n3(p.x * 38, p.y * 8, 42), 0, 1); V deep = hex(0x3f5f5b), foam = hex(0xd3dedd), sw = mxv(deep, foam, rush * 0.9f);
  c = mxv(c, sw, 0.95f * sm(0.25f, 0.6f, s)); float st = 0.5f + 0.9f * n3(p.x * 24, p.z * 1.6f, 61) + 0.7f * n3(p.x * 52, p.z * 3.2f, 62) + 0.35f * n3(p.x * 9, p.z * 7, 63); { float fr = froth(p); st = mx(st, 0.72f + 0.7f * n3(p.x * 15, p.y * 15, p.z * 15) + 0.5f * n3(p.x * 36, p.y * 36, p.z * 36), fr); } V vw = mxv(hex(0x5f7b80), hex(0xdce6e6), sm(0.05f, 0.9f, w) * cl(0.18f + 0.80f * st, 0, 1)); c = mxv(c, vw, sm(0.04f, 0.55f, w)); if (s > 0.4f) { m->f0 = 0.03f; m->rough = 0.2f; } if (w > 0.2f) m->f0 = 0;
  m->alb = c;
  /* it runs out into the map's own rock at the back and the sides, along cracks */
  float bk = sm(-0.95f, -0.66f, p.y + 0.24f * fbm(mul(p, 2.7f), 3) - 0.25f * fmaxf(0, fabsf(p.x) - 0.9f)); if (s > 0.3f) bk = fmaxf(bk, sm(-1.10f, -0.86f, p.y + 0.1f * n3(p.x * 9, p.y * 3, 6))); m->a = bk; m->in = bk < 1 ? 1 : 0; m->lift = w;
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
static float gout(float x, float y) { float a = atan2f(y, x), c = cosf(a), s = sinf(a); return 1.40f + 0.16f * s + 0.10f * c + 0.24f * n3(c * 1.5f + 3, s * 1.5f, 1) + 0.12f * n3(c * 3.6f, s * 3.6f + 5, 2) + 0.05f * n3(c * 9, s * 9, 3); }
static float grun(float x, float y, float *age) { /* the run-off: streams that wind, split and join as they go down */
  static const float A[7] = {0.42f, 1.02f, 1.80f, 2.42f, 3.42f, -0.62f, -1.45f}, W[7] = {0.8f, 1.0f, 0.55f, 1.0f, 0.75f, 0.65f, 0.45f}; float r = hypotf(x, y), a = atan2f(y, x), best = 0; *age = r / 1.9f;
  for (int i = 0; i < 7; i++) { float d = a - A[i] - 0.42f * n3(r * 2.1f, i * 5.f, 4) - 0.16f * n3(r * 6, i * 5.f, 5); d = atan2f(sinf(d), cosf(d)); if (fabsf(d) > 1.2f) continue;
    for (int j = 0; j < 3; j++) { float w = (0.035f + 0.055f * r) * W[i] * (j ? 0.7f : 1), off = d * r + (j ? (j == 1 ? 1 : -1) * (0.05f + 0.17f * r) * sm(0.55f, 1.4f, r) * (0.8f + 0.7f * n3(r * 2.6f, i * 3.f + j, 9)) : 0); best = fmaxf(best, (1 - sm(w * 0.2f, w * 1.3f, fabsf(off) + 0.035f * n3(x * 9, y * 9, 6))) * sm(0.20f, 0.42f, r) * (0.6f + 0.4f * W[i]) * (j ? 0.85f : 1)); } }
  return best;
}
static float gterr(float x, float y, float *f, int *lv) {
  float r = hypotf(x, y), R = gout(x, y), u = 1 - r / R, a = atan2f(y, x), lobe = 0.35f - fabsf(n3(x * 3.1f + 7, y * 3.1f, 7)) * 0.9f, lobe2 = 0.3f - fabsf(n3(x * 7.5f, y * 7.5f + 3, 8)) * 0.9f; (void)a;
  u += 0.12f * n3(x * 1.3f, y * 1.3f, 9) * sm(0, 0.3f, u) + 0.075f * lobe * sm(-0.02f, 0.2f, u) + 0.022f * lobe2; float q = powf(fmaxf(u, 0), 0.85f) * 6.2f; int i = (int)floorf(q); *lv = u <= 0 ? -1 : i; *f = q - i; float hold = 0.6f + 0.8f * h01(i, 3, 9);
  if (u <= 0) return u * 0.2f; float tw = 0.15f + 0.85f * sm(-0.16f, 0.16f, n3(x * 1.05f + 2.6f, y * 1.05f, 30)); /* (terraces in some places, a plain apron in others) */
  float st = mx(q - 1, i + sm(0.0f, 0.20f + 0.38f * sm(0.35f, -0.25f, y), *f) - 1 + 0.18f * sm(-0.4f, 0.2f, y) * expf(-(*f - 0.24f) * (*f - 0.24f) / 0.006f), tw); return 0.006f + 0.060f * st * (i > 0 ? 1 : 0.5f) + 0.012f * hold * (*f > 0.2f ? 1 : *f / 0.2f)
    + 0.017f * sm(-0.05f, 0.3f, n3(x * 1.6f + 3, y * 1.6f, 17)) * ({ float e = q * 4.3f + 1.1f * n3(x * 5, y * 5, 18); e -= floorf(e); sm(0, 0.3f, e) - e * 0.9f; });   /* (little steps on the steps) */
}
static float gpool(float x, float y, float f, int lv) { /* (a lens behind the rim, its ends running out to nothing; 1 where deep) */
  if (lv < 1 || lv > 4) return 0; float a = atan2f(y, x), r = hypotf(x, y), h = 1.5f * n3(cosf(a) * 1.25f + lv * 3.7f, sinf(a) * 1.25f + 2, 24) + 0.10f * n3(x * 5, y * 5, 26) - 0.04f, w = (f - 0.66f) / 0.36f + 0.22f * n3(x * 7, y * 7, 27);
  return cl((h * 2.6f - w * w) * 1.6f, 0, 1) * sm(0.52f, 0.64f, r);
}
static float gheight(float x, float y) {
  float f; int lv; float h = gterr(x, y, &f, &lv), r = hypotf(x * 1.02f, y), k = 0.42f + 0.09f * n3(x / (r + 0.1f) * 1.4f, y / (r + 0.1f) * 1.4f, 10), age, run = grun(x, y, &age), pl = gpool(x, y, f, lv);
  float cone = 0.50f * expf(-powf(r / k, 2.2f)) * (1 + 0.24f * n3(x * 5, y * 5, 11) + 0.12f * n3(x * 11, y * 11, 16)), bead = (1 - sm(0, 0.15f, pl)) * (0.026f * fabsf(n3(x * 17, y * 17, 12)) + 0.014f * fabsf(n3(x * 38, y * 38, 13))) * (0.35f + sm(0.9f, 0.3f, r)) * sm(1.5f, 1.2f, r);
  h += cone + bead - 0.022f * run * sm(0.3f, 0.6f, r) + (0.004f * fbm(v3(x * 30, y * 30, 1), 3) + 0.010f * fbm(v3(x * 8, y * 8, 1), 3)) * (1 - sm(0, 0.15f, pl)) - 0.010f * sm(0, 0.2f, pl);
  float vx = x + 0.025f * n3(y * 9, 1, 14), vy = y * 1.12f + 0.025f * n3(x * 9, 5, 14), v = hypotf(vx, vy); h -= 0.42f * (1 - sm(0.075f, 0.150f, v)) - 0.035f * expf(-(v - 0.175f) * (v - 0.175f) / 0.0016f); return h;
}
static float geyser_shape(V p) {
  float d = (p.z - gheight(p.x, p.y)) * 0.55f;
  /* lumps of old sinter broken off, round its foot */
  static const float B[][3] = {{1.16f, 0.86f, 0.075f}, {1.31f, 0.71f, 0.05f}, {-1.18f, 0.80f, 0.06f}, {-1.36f, -0.42f, 0.07f}, {0.42f, 1.32f, 0.055f}, {1.44f, -0.30f, 0.06f}, {-0.36f, 1.38f, 0.045f}, {0.93f, -1.06f, 0.05f}};
  for (int i = 0; i < 8; i++) { V q = v3(p.x - B[i][0], p.y - B[i][1], (p.z - B[i][2] * 0.3f) * 1.3f); if (dot(q, q) > 0.05f) continue; d = fminf(d, (len(q) - B[i][2] - brk(add(p, v3(i, 0, 0)), 11, 0.5f, 0.2f, 0.05f, 15, 0)) * 0.7f); }
  return d;
}
static void geyser_mat(V p, V n, M *m) {
  float x = p.x, y = p.y, f, age, r = hypotf(x, y); int lv; gterr(x, y, &f, &lv); float run = grun(x, y, &age), v = hypotf(x, y * 1.12f), a = fbm(v3(x * 3, y * 3, 2), 4), g = fbm(v3(x * 22, y * 22, 3), 3), ed = 1 - r / gout(x, y);
  V c = mxv(hex(0x8b7d64), hex(0xc0ae8d), sm(-0.4f, 0.45f, a)); c = mxv(c, hex(0xcfc2a6), 0.50f * sm(0.60f, 0.25f, r)); c = mxv(c, hex(0x6f6556), 0.6f * sm(0.05f, 0.5f, -g + 0.4f * a)); c = mul(c, 1 + 0.22f * g);
  c = mxv(c, hex(0x8f6c42), 0.50f * sm(0.0f, 0.5f, n3(x * 1.7f, y * 1.7f, 20) + 0.4f * g) * sm(0.3f, 0.7f, r));      /* old iron stain */
  c = mul(c, 1 - 0.38f * sm(0.93f, 0.75f, n.z) * (r > 0.55f ? 1 : 0.3f) * (0.6f + 0.8f * fabsf(n3(atan2f(y, x) * 14, r * 2, 29))));  /* the risers, darker and streaked */
  /* mats of living colour where the warm water runs: pale by the vent, then ochre, rust, brown, drawn out along the flow */
  float an = atan2f(y, x), st = 0.55f + 0.9f * n3(an * 13, r * 2.4f, 21) + 0.6f * n3(an * 30, r * 5, 22) + 0.4f * g, t = cl(age * 1.25f + 0.30f * n3(x * 3, y * 3, 23), 0, 1);
  V mt = mxv(mxv(hex(0xb4903f), hex(0x8e5729), sm(0.24f, 0.56f, t)), hex(0x4c3222), sm(0.55f, 0.95f, t)); float ma = cl(run * 1.8f * st + 0.55f * run, 0, 1) * sm(0.24f, 0.48f, r); c = mxv(c, mt, 0.90f * ma); m->f0 = 0.035f * sm(0.2f, 0.7f, run); m->rough = 0.25f;
  /* pools held behind the rims: clear and blue-green, darker where deep, a stained edge */
  float pool = gpool(x, y, f, lv);
  if (pool > 0.01f) { float dp = sm(0.15f, 1.0f, pool); V w = mxv(hex(0x8f9778), hex(0x24606a), dp * (0.85f + 0.35f * a)); w = mxv(w, hex(0x8b6330), 0.70f * (1 - sm(0.05f, 0.40f, pool))); c = mxv(c, w, 0.95f * sm(0.0f, 0.22f, pool)); if (pool > 0.2f) { m->f0 = 0.03f; m->rough = 0.10f; } }
  float vt = 1 - sm(0.095f, 0.165f, v + 0.02f * n3(x * 14, y * 14, 25)); c = mxv(c, hex(0x14181a), vt * 0.94f); c = mxv(c, hex(0x54616a), 0.35f * vt * sm(0.0f, -0.12f, p.z)); if (vt > 0.5f) { m->f0 = 0.03f; m->rough = 0.2f; }
  if (n.z < 0.97f && r > gout(x, y) * 0.98f) c = mxv(c, hex(0x9a8f7c), 0.6f);
  m->alb = c; m->a = lv < 0 && p.z < 0.02f ? 0 : sm(-0.01f, 0.05f, ed + 0.035f * g) ; if (r > gout(x, y) && p.z > 0.012f) m->a = 1; m->in = 0;
}
static V geyser_gnd(float x, float y, float *a, float *aux) { /* the crust and the stain it leaves on the ground about it */
  float age, run = grun(x, y, &age), r = hypotf(x, y), o = r - gout(x, y), g = fbm(v3(x * 7, y * 7, 31), 4), k = fbm(v3(x * 2.2f, y * 2.2f, 32), 3); *aux = 0;
  float pale = 0.62f * sm(0.34f, -0.04f, o + 0.50f * g + 0.25f * k + 0.08f * n3(x * 18, y * 18, 33)), t = cl(age * 1.15f + 0.22f * n3(x * 3, y * 3, 23), 0, 1), ma = 0.80f * run * cl(0.7f + 0.9f * g, 0, 1) * sm(0.50f, 0.02f, o); V mt = mxv(hex(0x7d532e), hex(0x46301f), sm(0.55f, 0.95f, t));
  *a = 1 - (1 - pale) * (1 - ma); return mxv(mul(hex(0xa39680), 1 + 0.30f * g), mt, *a > 0.01f ? cl(ma / *a, 0, 1) : 0);
}

/* ------------------------------------------------------------------ 2: the Stone Forest, a pillar at a time */
/* PR: height, half width, how far its cap stands out, seed, lean. Drums of red sandstone, evenly bedded, cut by the wind, the soft beds deepest. */
#define PH PR[0]
#define PW PR[1]
#define PC PR[2]
#define PS ((int)PR[3])
#define PL PR[4]
static float pdrum(float z, int *k) { float u = z / 0.205f + 0.10f * sinf(z * 7 + PS) + 100; *k = (int)floorf(u); return u - *k; }
static float pwide(float z, float *gr) { /* its half width at height z; *gr: how deep in the groove between two drums */
  int k; float u = pdrum(z, &k), t = cl(z / PH, 0, 1.05f), soft = h01(k, 7, PS); *gr = 1 - sm(0.0f, 0.13f + 0.10f * soft, u) * sm(1.0f, 0.90f, u);
  float w = PW * (1.16f - 0.34f * t + 0.10f * n3(z * 1.7f, 3, PS)) + 0.030f * h3(k, 5, PS) - 0.045f * *gr - 0.045f * (soft > 0.66f ? 1 : 0) - 0.035f * expf(-(z - 0.24f) * (z - 0.24f) / 0.012f);
  w += 0.045f * sm(0.10f, 0.0f, z); float c = sm(PH - 0.40f, PH - 0.30f, z); return w + PC * c * (1 - 0.25f * sm(PH - 0.12f, PH, z)); }
static float pbank(float x, float y) { float r = hypotf(x * 0.92f - 0.03f, y - 0.03f); return 0.15f * expf(-powf(fmaxf(0, r + 0.055f * n3(x * 3.1f, y * 3.1f, PS + 41)) / (PW + 0.095f), 3.2f)) * (1 + 0.35f * n3(x * 5, y * 5, PS + 40)) - 0.014f + 0.004f * n3(x * 30, y * 30, PS); } /* sand banked round its foot */
static V ptalus(int i, float *s) { float a = 0.8f + PS + (i % 3) * 1.9f + 0.95f * h3(i, 1, PS), r = PW + 0.05f + 0.24f * h01(i, 2, PS); *s = 0.016f + 0.05f * powf(h01(i, 3, PS), 3) + (i < 3 ? 0.03f + 0.02f * h01(i, 4, PS) : 0); return v3(r * cosf(a) + 0.02f, r * sinf(a) * 0.95f + 0.03f, *s * 0.35f + 0.03f); }
static float pillar_shape(V p) {
  float gr, z = p.z, w = pwide(z, &gr), x = p.x - PL * z - 0.03f * n3(z * 1.3f, 1, PS), y = p.y - 0.4f * PL * z * h3(1, 1, PS), a = atan2f(y, x), c = cosf(a), s = sinf(a); int k; pdrum(z, &k);
  w *= 1 + 0.16f * n3(c * 1.3f + PS, s * 1.3f, 41) + 0.10f * n3(c * 2.6f + k * 0.55f, s * 2.6f, 42); V q = v3(p.x, p.y, z * 0.62f + 0.31f * h01(k, 8, PS));
  float r = brk(q, 4.2f, 0.30f, 0.10f, 0.13f, 43 + PS, 0) + brk(p, 10, 0.34f, 0.14f, 0.07f, 44, 0) * 0.9f + 0.010f * fbm(v3(p.x * 14, p.y * 14, z * 30), 3);
  float top = PH - 0.05f + 0.06f * n3(p.x * 4, p.y * 4, PS) - 0.10f * fmaxf(0, x) , d = smax(hypotf(x, y * 1.05f) - w, z - top, 0.05f) - r; d = fmaxf(d, fmaxf(z - top - 0.004f, hypotf(x, y) - w - (z > PH - 0.25f ? 0.012f : 0.045f)));
  d = smin(d * 0.72f, (z - pbank(p.x, p.y)) * 0.7f, 0.035f);
  if (z < 0.25f) for (int i = 0; i < 17; i++) { float sz; V b = ptalus(i, &sz); q = v3(p.x - b.x, p.y - b.y, p.z - b.z); if (dot(q, q) > 0.04f) continue; float t = i * 1.7f, ct = cosf(t), st = sinf(t); q = v3(q.x * ct + q.y * st, -q.x * st + q.y * ct, q.z); V e = v3(fabsf(q.x) * 0.85f, fabsf(q.y), fabsf(q.z) * 1.35f); d = fminf(d, (fmaxf(fmaxf(e.x + 0.3f * e.y, e.y + 0.25f * e.z), fmaxf(e.z + 0.2f * e.x, len(q) * 0.9f)) - sz - brk(p, 16, 0.35f, 0.1f, 0.04f, 45, 0)) * 0.7f); }
  return d;
}
static void pillar_mat(V p, V n, M *m) {
  static const unsigned B[6] = {0x9c4a2c, 0x7a3522, 0xac5a36, 0x8a4029, 0xc08358, 0x662e20}; int k; float u = pdrum(p.z + 0.012f * n3(p.x * 6, p.y * 6, 1), &k), a = fbm(mul(p, 5), 4), g = fbm(mul(p, 30), 3), cr = 0; brk(v3(p.x, p.y, p.z * 0.62f + 0.31f * h01(k, 8, PS)), 4.2f, 0.3f, 0.1f, 0.1f, 43 + PS, &cr);
  V c = hex(B[(int)(h01(k, 9, PS) * 5.99f)]); float fine = n3(p.x * 2 + 5, p.y * 2, p.z * 46 + 3 * n3(p.x * 3, p.y * 3, 6)); c = mul(c, 1 + 0.26f * a + 0.22f * g + 0.20f * fine); c = mxv(c, hex(0xc9a07a), 0.35f * sm(0.72f, 0.86f, u) * h01(k, 4, PS));
  c = mul(c, 1 - 0.5f * cr); float an = atan2f(p.y, p.x), streak = sm(0.05f, 0.40f, n3(an * 5, p.z * 0.7f, 50) + 0.5f * n3(an * 14, p.z * 1.6f, 51)) * sm(0.55f, 0.1f, fabsf(n.z)); c = mxv(c, hex(0x3b2219), 0.55f * streak * sm(0.15f, 0.5f, p.z / PH)); /* desert varnish */
  float dust = sm(0.55f, 0.90f, n.z + 0.25f * g) * 0.75f; c = mxv(c, hex(0xb0714a), dust); float bank = pbank(p.x, p.y), sand = sm(0.030f, 0.004f, p.z - bank); c = mxv(c, mul(hex(0x95623e), 1 + 0.22f * g + 0.22f * a), sand);
  m->alb = c; m->f0 = 0; float r = hypotf(p.x * 0.92f - 0.03f, p.y - 0.03f); m->a = sand > 0.5f ? sm(PW + 0.19f, PW + 0.01f, r + 0.09f * n3(p.x * 4, p.y * 4, 60) + 0.05f * n3(p.x * 13, p.y * 13, 61)) : 1;
}
static V pillar_gnd(float x, float y, float *a, float *aux) { /* red grit fallen from it */
  float r = hypotf(x * 0.95f, y), g = fbm(v3(x * 8, y * 8, PS), 4); *aux = 0; *a = 0.55f * sm(0.62f, 0.20f, r + 0.26f * g + 0.12f * n3(x * 3, y * 3, PS)) + 0.5f * sm(0.42f, 0.5f, n3(x * 26, y * 26, PS + 3) - 0.35f * sm(0.35f, 0.7f, r)); *a = cl(*a, 0, 0.8f); return mul(hex(0x9a5e3b), 1 + 0.35f * g);
}

/* ------------------------------------------------------------------ 3: the Ring Shard Spire */
/* A shard of a broken moon, standing where it struck: scorched outside, pale where it has split, the ground heaved up round it in slabs, violet crystal in its cracks and round its foot. */
typedef struct { V b, d, u, v; float l, r; } Xt; static Xt XT[128]; static int NX;
static void xt(V b, V d, float l, float r) { if (NX >= 128) return; Xt *c = &XT[NX++]; c->b = b; c->d = d = nrm(d); c->l = l; c->r = r; float a = NX * 1.3f; V t = nrm(cross(d, v3(cosf(a), sinf(a), 0.3f))); c->u = t; c->v = cross(d, t); }
static inline V axis(float z) { return v3(-0.10f + 0.165f * z, -0.22f - 0.055f * z, z); }                   /* its middle at height z: it leans */
static const float SF[8][3] = {{0.98f, 0.74f, 0.96f}, {2.52f, 0.88f, 1.00f}, {3.45f, 0.74f, 0.98f}, {4.45f, 0.62f, 1.03f}, {5.45f, 0.66f, 0.97f}, {0.12f, 0.62f, 0.90f}, {1.76f, 0.84f, 0.80f}, {3.0f, 0.86f, 0.62f}}; /* its faces: which way, how far out at the foot, how high it goes: the sun is on the ones to the left, those to the right are dark */
#define SH 4.30f
static float faces(V p, int *which) { V m = axis(p.z); float x = p.x - m.x, y = p.y - m.y, d = -9; for (int i = 0; i < 8; i++) { float s = cl(p.z / (SH * SF[i][2]), 0, 1.4f), e = x * cosf(SF[i][0]) + y * sinf(SF[i][0]) - SF[i][1] * (1 - 0.72f * s - 0.28f * s * s * s) - 0.06f * n3(p.z * 1.6f, i * 7.f, 70); if (e > d) { d = e; if (which) *which = i; } } return d; }
static float sliver(V p, V b, V a, float h, float w, float t) { V q = add(p, mul(b, -1)); float z = dot(q, a = nrm(a)); V r = add(q, mul(a, -z)); float s = cl(z / h, 0, 1.3f), d = -9; for (int i = 0; i < 5; i++) { float g = t + i * 1.2566f + 0.3f * h3(i, (int)(t * 9), 71); d = fmaxf(d, r.x * cosf(g) + r.y * sinf(g) - w * (0.8f + 0.4f * h01(i, (int)(t * 7), 72)) * (1 - s * (0.6f + 0.4f * s))); } return d; }
static void spire_init(void) {
  NX = 0; Rn r = {90127u}; for (int i = 0; i < 9; i++) rn(&r);
  /* up a crack in the faces toward us, large below, small above; two shorter seams */
  static const float SEAM[3][5] = {{0.15f, 3.05f, 2.15f, 1.60f, 54}, {0.30f, 1.30f, 0.80f, 1.15f, 14}, {0.8f, 1.9f, 3.1f, 2.75f, 10}};
  for (int k = 0; k < 3; k++) for (int i = 0; i < (int)SEAM[k][4]; i++) { float f = (i + rn(&r)) / SEAM[k][4], z = SEAM[k][0] + (SEAM[k][1] - SEAM[k][0]) * f, a = SEAM[k][2] + (SEAM[k][3] - SEAM[k][2]) * f + 0.30f * (rn(&r) - 0.5f) * (1.4f - f); V m = axis(z), o = v3(cosf(a), sinf(a), 0); float w = 0.2f; for (; w < 1.3f; w += 0.01f) if (faces(add(m, mul(o, w)), 0) > -0.03f) break; float big = (1 - 0.62f * f) * (0.55f + 0.75f * rn(&r) * rn(&r) + 0.2f);
    xt(add(m, mul(o, w - 0.05f)), v3(0.75f * o.x + 1.7f * (rn(&r) - 0.5f), 0.55f * o.y + 0.5f * (rn(&r) - 0.5f), 0.7f + 1.3f * rn(&r)), 0.52f * big, 0.038f * big + 0.008f); }
  /* and in clumps round its foot */
  static const float CL[7][4] = {{-0.98f, 0.60f, 0.95f, 11}, {0.34f, 1.02f, 1.10f, 14}, {1.20f, 0.40f, 0.80f, 9}, {-0.34f, 1.10f, 0.6f, 7}, {-1.26f, -0.24f, 0.6f, 6}, {1.10f, -0.55f, 0.55f, 5}, {0.84f, 0.92f, 0.5f, 5}};
  for (int k = 0; k < 7; k++) for (int i = 0; i < (int)CL[k][3]; i++) { float a = 6.2832f * (i + 0.7f * rn(&r)) / CL[k][3], t = i ? 0.25f + 0.75f * rn(&r) : 0.12f, big = CL[k][2] * (i ? 0.30f + 0.62f * rn(&r) : 1.05f); xt(v3(CL[k][0] + 0.10f * cosf(a) * (i > 0), CL[k][1] + 0.10f * sinf(a) * (i > 0), 0.02f), v3(t * cosf(a) + 0.12f * CL[k][0], t * sinf(a) + 0.12f * CL[k][1], 0.9f), 0.66f * big, 0.043f * (0.45f + 0.65f * big)); }
}
static float crystals(V p, int *id) { float d = 9; for (int i = 0; i < NX; i++) { const Xt *c = &XT[i]; V q = sub(p, c->b); float h = dot(q, c->d), R = c->l * 0.5f + c->r + 0.05f; { float e = dot(q, q) - 2 * h * c->l * 0.5f + c->l * c->l * 0.25f; if (e > (R + d) * (R + d)) continue; } float x = dot(q, c->u), y = dot(q, c->v), k = c->r * (1 - 0.16f * h / c->l), w = fmaxf(fabsf(x), fmaxf(fabsf(0.5f * x + 0.866f * y), fabsf(0.5f * x - 0.866f * y) * 1.12f)), e = fmaxf(fmaxf(w - k * 0.96f, 0.90f * w + 0.38f * (h - c->l)), -h - 0.12f); if (e < d) { d = e; *id = i; } } return d; }
static float sbank(float x, float y) { float r = hypotf(x, y * 1.04f + 0.05f), a = 0.13f * n3(x * 1.3f, y * 1.3f, 73); return 0.20f * expf(-powf(fabsf(r - 0.92f + a) / 0.36f, 2.2f)) * (1 + 0.6f * n3(x * 3, y * 3, 74)) + 0.030f * n3(x * 7, y * 7, 75) * sm(1.6f, 1.2f, r) + 0.010f * n3(x * 24, y * 24, 76) - 0.030f * sm(1.0f, 1.5f, r); }
static float slabs(V p) { float d = 9; if (p.z > 0.75f) return p.z - 0.6f; for (int i = 0; i < 26; i++) { float a = i * 2.39996f + 0.4f * h3(i, 1, 77), r = 0.86f + 0.52f * h01(i, 2, 77), s = 0.10f + 0.17f * h01(i, 3, 77) * h01(i, 4, 77) + 0.03f; V b = v3(r * cosf(a), r * sinf(a) - 0.05f, 0.10f - 0.08f * (r - 0.86f)), q = sub(p, b); if (dot(q, q) > (d + 0.45f) * (d + 0.45f)) continue; float c = cosf(a), t = sinf(a), u = q.x * c + q.y * t, v = -q.x * t + q.y * c, k = 0.45f + 0.55f * h01(i, 5, 77), ck = cosf(k), sk = sinf(k), U = u * ck - q.z * sk, Z = u * sk + q.z * ck, y = 0.6f * h3(i, 6, 77); float U2 = U * cosf(y) + v * sinf(y), V2 = -U * sinf(y) + v * cosf(y); d = fminf(d, fmaxf(fmaxf(fabsf(U2) + 0.22f * V2 - s, fabsf(V2) - 0.18f * U2 - s * 0.85f), fabsf(Z) - 0.045f - 0.03f * h01(i, 7, 77))); } return d; }
static float srock(V p) {
  float f = faces(p, 0), d = f; if (d > 0.9f) return d - 0.2f; V w = add(p, mul(v3(n3(p.x * 1.4f, p.y * 1.4f, p.z * 1.4f), n3(p.x * 1.4f + 9, p.y * 1.4f, p.z * 1.4f), 0), 0.12f)); float up = sm(0.2f, 1.2f, p.z), r = brk(v3(w.x, w.y, w.z * 0.55f), 1.25f, 0.22f, 0.12f, 0.035f, 78, 0) + brk(v3(w.x, w.y, w.z * 0.8f), 3.6f, 0.26f, 0.08f, 0.035f, 79, 0) * 0.9f + brk(p, 10, 0.24f, 0.06f, 0.03f, 80, 0) * 0.8f + 0.007f * fbm(mul(p, 20), 3); r *= 1 - 0.92f * sm(2.5f, 3.4f, p.z);
  d = fmaxf(d - r, f - 0.055f); float e = fminf(sliver(p, v3(0.60f, 0.10f, 0), v3(0.40f, 0.10f, 1), 1.55f, 0.36f, 0.3f), sliver(p, v3(-0.74f, 0.06f, 0), v3(-0.42f, 0.10f, 1), 1.05f, 0.33f, 1.1f)); (void)up; return fminf(d, e - r) * 0.62f;
}
static float spire_shape(V p) { int k; float d = srock(p); d = fminf(d, (slabs(p) - (p.z < 0.8f ? brk(p, 6, 0.3f, 0.1f, 0.05f, 81, 0) : 0)) * 0.8f); d = smin(d, (p.z - sbank(p.x, p.y)) * 0.7f, 0.03f); return fminf(d, crystals(p, &k)); }
static void spire_mat(V p, V n, M *m) {
  int id = 0; float dc = crystals(p, &id), g = fbm(mul(p, 24), 3), a = fbm(mul(p, 2.6f), 4), r = hypotf(p.x, p.y);
  if (dc < 0.006f) { const Xt *c = &XT[id]; float h = cl(dot(sub(p, c->b), c->d) / c->l, 0, 1), v = h01(id, 1, 82), fl = 0.5f + 0.9f * n3(p.x * 13, p.y * 13, p.z * 7 + id); V k = mxv(mxv(hex(0x2a1560), hex(0x5c38bc), sm(0.0f, 0.7f, h)), hex(0xc6b2f8), 0.62f * sm(0.60f, 1.0f, h) + 0.34f * sm(0.55f, 0.9f, fl) * h); m->alb = mul(k, 0.75f + 0.45f * v); m->f0 = 0.10f; m->rough = 0.10f; m->thin = 0.15f; m->tcol = v3(0.34f, 0.22f, 1.0f); m->emit = mul(mxv(v3(0.20f, 0.09f, 0.95f), v3(0.62f, 0.44f, 1.0f), 0.75f * h * h + 0.25f * cl(fl, 0, 1)), 0.45f + 0.75f * h); m->a = 1; return; }
  float rk = srock(p), bk = p.z - sbank(p.x, p.y), cr = 0; { V w = add(p, mul(v3(n3(p.x * 1.4f, p.y * 1.4f, p.z * 1.4f), n3(p.x * 1.4f + 9, p.y * 1.4f, p.z * 1.4f), 0), 0.12f)); brk(v3(w.x, w.y, w.z * 0.8f), 3.6f, 0.3f, 0.1f, 0.1f, 79, &cr); } V c;
  if (rk < 0.012f) { /* moon rock: pale and speckled where it has split, a burnt crust where it has not */
    float cl1 = n3(p.x * 8, p.y * 8, p.z * 8), cl2 = n3(p.x * 19, p.y * 19, p.z * 19); c = mxv(hex(0x827b73), hex(0xaaa297), sm(-0.4f, 0.4f, a)); c = mxv(c, hex(0xc9c2b7), 0.50f * sm(0.35f, 0.5f, cl1) + 0.35f * sm(0.42f, 0.55f, cl2)); c = mxv(c, hex(0x5b5651), 0.45f * sm(0.38f, 0.52f, -cl1)); c = mul(c, 1 + 0.25f * g);
    float bu = sm(0.10f, 0.24f, fbm(v3(p.x * 1.4f + 4, p.y * 1.4f, p.z * 0.7f), 4) + 0.07f * (p.z - 2.2f) - 0.05f * n.y); c = mxv(c, mul(mxv(hex(0x2a2523), hex(0x453a34), sm(-0.3f, 0.4f, a + g)), 1), 0.86f * bu); m->f0 = 0.035f * bu; m->rough = 0.45f; c = mul(c, 1 - 0.30f * cr); c = mxv(c, hex(0x5a5148), 0.5f * sm(0.35f, 0.05f, p.z)); }
  else { c = mxv(hex(0x312c2a), hex(0x57504a), sm(-0.4f, 0.45f, a + 0.6f * g)); float ash = sm(0.03f, 0.0f, bk); c = mxv(c, mul(hex(0x4a433d), 1 + 0.3f * g + 0.2f * a), 0.8f * ash); c = mxv(c, hex(0x8a837b), 0.45f * sm(0.25f, 0.45f, n3(p.x * 21, p.y * 21, p.z * 21)) * sm(1.5f, 0.7f, r)); if (bk < 0.02f) m->a = sm(1.62f, 1.18f, r + 0.22f * n3(p.x * 3, p.y * 3, 83) + 0.06f * n3(p.x * 11, p.y * 11, 84)); else m->a = 1; }
  if (rk < 0.012f) m->a = 1;
  float near = 9; for (int i = 0; i < NX; i++) { V q = sub(p, XT[i].b); near = fminf(near, dot(q, q)); } c = mxv(c, hex(0x54429a), 0.45f * expf(-near / 0.012f)); m->alb = c;
}
static V spire_gnd(float x, float y, float *a, float *aux) { /* ash and pale grit thrown out from it, in rays */
  float r = hypotf(x, y), t = atan2f(y, x), g = fbm(v3(x * 7, y * 7, 85), 4), ray = 0.5f + 0.9f * n3(cosf(t) * 5, sinf(t) * 5, 86); *aux = 0; float d = 0.62f * sm(1.75f, 1.0f, r + 0.4f * g), p = 0.5f * sm(0.40f, 0.55f, n3(x * 24, y * 24, 87) + 0.15f * ray - 0.45f * sm(1.1f, 2.3f, r)); *a = cl(d + p, 0, 0.8f); return mxv(mul(hex(0x3d3733), 1 + 0.3f * g), hex(0x837b72), *a > 0.01f ? cl(p / *a, 0, 1) : 0);
}

/* ------------------------------------------------------------------ which */
static float shape(V p) { switch (SC) { case 0: return falls_shape(p); case 1: return geyser_shape(p); case 2: return pillar_shape(p); case 3: return spire_shape(p); } return 9; }
static void mat(V p, V n, M *m) { switch (SC) { case 0: falls_mat(p, n, m); break; case 1: geyser_mat(p, n, m); break; case 2: pillar_mat(p, n, m); break; case 3: spire_mat(p, n, m); break; } }
static V gnd(float x, float y, float *a, float *aux) { *a = 0; *aux = 0; switch (SC) { case 0: return falls_gnd(x, y, a, aux); case 1: return geyser_gnd(x, y, a, aux); case 2: return pillar_gnd(x, y, a, aux); case 3: return spire_gnd(x, y, a, aux); } return GCOL; }
static void prepare(void) { if (SC == 3) spire_init(); }

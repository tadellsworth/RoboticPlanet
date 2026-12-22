// The wildebeest. Units: the withers stand 1 high, the ground at y = 0, facing +x.
#pragma once
#include "hoof.h"
static Kind makeGnu(char opt) {
  Kind K; Hoofed& D = K.D; Species& S = K.S; const bool A = opt == 'A', B = opt == 'B', C = opt == 'C'; (void)A;
  D.torso = {
    {-.545f, .765f, -.545f, .670f, .050f}, {-.500f, .815f, -.490f, .590f, .110f}, {-.410f, .858f, -.380f, .545f, .158f}, {-.300f, .872f, -.265f, .520f, .176f}, {-.170f, .886f, -.150f, .492f, .188f}, {-.040f, .900f, -.030f, .462f, .200f},
    {.100f, .938f, .110f, .436f, .198f}, {.225f, .998f, .250f, .432f, .178f}, {.320f, 1.018f, .385f, .468f, .158f}, {.415f, 1.005f, .500f, .550f, .125f}, {.500f, .965f, .560f, .660f, .080f} };
  D.neck = { {.250f, .975f, .400f, .520f, .110f}, {.390f, 1.002f, .505f, .565f, .110f}, {.500f, .995f, .590f, .655f, .098f}, {.600f, .990f, .665f, .745f, .080f}, {.690f, .998f, .725f, .820f, .064f} };
  { // the head: along its own axis, crown to muzzle: how far the forehead side and the jaw side stand off it
    V2 o{.722f, .962f}; float a = -1.02f, L = .455f; V2 d{std::cos(a), std::sin(a)}, n{-d.y, d.x}; float T[][5] = {{-.06f, .040f, .045f, .040f, 2}, {.08f, .062f, .082f, .060f, 2.2f}, {.24f, .066f, .108f, .066f, 2.3f}, {.42f, .062f, .098f, .058f, 2.3f}, {.60f, .060f, .070f, .047f, 2.4f}, {.76f, .058f, .054f, .044f, 2.6f}, {.90f, .056f, .050f, .050f, 2.7f}, {1.0f, .036f, .036f, .046f, 2.6f}};
    for (auto& t : T) { V2 c{o.x + d.x * L * t[0], o.y + d.y * L * t[0]}; D.head.push_back({c.x + n.x * t[1], c.y + n.y * t[1], c.x - n.x * t[2], c.y - n.y * t[2], t[3], 0, t[4]}); } D.nose = {o.x + d.x * L * 1.05f, o.y + d.y * L * 1.05f}; }
  D.fore = { {.350f, .900f, .235f, .880f, .040f, .095f}, {.430f, .770f, .215f, .760f, .062f, .115f}, {.462f, .655f, .222f, .640f, .066f, .118f}, {.405f, .545f, .232f, .548f, .058f, .112f}, {.380f, .465f, .262f, .468f, .045f, .108f}, {.362f, .390f, .285f, .390f, .034f, .104f}, {.352f, .322f, .296f, .322f, .0265f, .100f},
    {.350f, .288f, .295f, .284f, .0280f, .100f}, {.342f, .245f, .300f, .245f, .021f, .099f}, {.338f, .165f, .301f, .165f, .0175f, .098f}, {.345f, .092f, .298f, .084f, .0230f, .098f}, {.357f, .058f, .314f, .050f, .0195f, .099f}, {.378f, .034f, .318f, .030f, .0260f, .100f}, {.396f, -.004f, .322f, -.004f, .0300f, .101f} };
  D.hind = { {-.300f, .790f, -.470f, .775f, .055f, .085f}, {-.255f, .690f, -.555f, .690f, .084f, .104f}, {-.235f, .585f, -.552f, .590f, .076f, .112f}, {-.262f, .505f, -.525f, .512f, .054f, .110f}, {-.330f, .440f, -.508f, .450f, .038f, .104f}, {-.396f, .380f, -.514f, .398f, .0285f, .100f}, {-.434f, .322f, -.532f, .356f, .0280f, .100f},
    {-.450f, .268f, -.514f, .274f, .0215f, .099f}, {-.446f, .175f, -.488f, .175f, .0180f, .098f}, {-.430f, .092f, -.480f, .084f, .0235f, .098f}, {-.415f, .058f, -.459f, .050f, .0195f, .099f}, {-.392f, .034f, -.453f, .030f, .0255f, .100f}, {-.370f, -.004f, -.448f, -.004f, .0295f, .101f} };
  D.tail = { {{-.555f, .800f, 0}, .030f, .030f}, {{-.605f, .745f, 0}, .022f, .022f}, {{-.632f, .660f, 0}, .016f, .017f}, {{-.642f, .570f, 0}, .013f, .014f}, {{-.645f, .490f, 0}, .010f, .011f} };
  D.jLoinPel = {-.22f, .74f}; D.jLoinChest = {.05f, .76f}; D.jN1 = {.40f, .80f}; D.jN2 = {.525f, .835f}; D.jN3 = {.625f, .875f}; D.jHead = {.705f, .935f}; D.jT1 = {-.525f, .785f}; D.jT2 = {-.584f, .67f}; D.jT3 = {-.599f, .57f};
  { V2 f[6] = {{.285f, .880f}, {.405f, .665f}, {.285f, .530f}, {.325f, .288f}, {.322f, .086f}, {.390f, .0f}}; std::copy(f, f + 6, D.F); V2 h[5] = {{-.390f, .715f}, {-.290f, .545f}, {-.494f, .345f}, {-.455f, .086f}, {-.376f, .0f}}; std::copy(h, h + 5, D.H); }
  D.bT = {{PEL, 0, 0}, {LOIN, 3.0f, 1.0f}, {CHEST, 5.0f, 1.1f}}; D.bN = {{CHEST, 0, 0}, {N1, 1.1f, .8f}, {N2, 2.3f, .6f}, {N3, 3.2f, .5f}}; D.bH = {{N3, 0, 0}, {HEAD, .5f, .6f}};
  D.bF = {{0, 0, 0}, {1, 2.0f, .7f}, {2, 3.3f, .7f}, {3, 7.0f, .45f}, {4, 10.0f, .4f}}; D.bHi = {{0, 0, 0}, {1, 3.0f, .9f}, {2, 6.0f, .5f}, {3, 9.0f, .4f}};
  // muscle: shoulder blade, triceps, the ribcage's roundness, haunch, the hollow of the flank, hip bone, neck cord, cheek, brow, nostril
  D.bumps = { {{.285f, .820f, .150f}, {.050f, .130f, .06f}, -.35f, .020f}, {{.345f, .760f, .150f}, {.014f, .13f, .06f}, -.35f, -.010f}, {{.255f, .630f, .175f}, {.080f, .075f, .06f}, .2f, .022f}, {{.425f, .665f, .13f}, {.045f, .06f, .06f}, 0, .016f}, {{.150f, .650f, .20f}, {.026f, .15f, .07f}, .15f, -.018f},
    {{-.04f, .650f, .20f}, {.13f, .13f, .06f}, 0, .010f}, {{-.215f, .650f, .20f}, {.040f, .10f, .08f}, .35f, -.026f}, {{-.36f, .690f, .18f}, {.085f, .11f, .06f}, .1f, .018f}, {{-.300f, .800f, .16f}, {.060f, .035f, .05f}, .2f, .010f}, {{-.470f, .600f, .13f}, {.022f, .13f, .05f}, .15f, -.012f}, {{-.525f, .690f, .07f}, {.03f, .05f, .04f}, 0, .014f}, {{-.270f, .560f, .13f}, {.04f, .04f, .05f}, 0, .010f},
    {{.560f, .800f, .085f}, {.09f, .035f, .05f}, .45f, .012f}, {{.480f, .72f, .1f}, {.04f, .1f, .05f}, .5f, -.014f}, {{.790f, .925f, .055f}, {.035f, .025f, .03f}, -1.0f, .012f}, {{.758f, .790f, .060f}, {.05f, .045f, .03f}, -1.0f, .014f}, {{.845f, .745f, .05f}, {.07f, .012f, .03f}, -1.0f, -.006f}, {{.940f, .600f, .045f}, {.022f, .022f, .02f}, 0, .012f}, {{.945f, .565f, .047f}, {.012f, .012f, .015f}, 0, -.012f},
    {{.310f, .500f, .10f}, {.03f, .07f, .05f}, 0, .006f}, {{-.500f, .47f, .1f}, {.012f, .06f, .04f}, .2f, .005f} };
  for (auto& b : D.bumps) b.amp *= 1.45f;
  if (B) { for (auto& c : D.torso) { float m = (c.ty + c.by) / 2; c.by = lerp(c.by, m, .05f); c.w *= .95f; } }
  if (C) { for (auto& c : D.torso) { float u = sst(-.2f, .3f, c.tx); c.ty += .040f * u; c.by -= .030f * u + .008f; c.w *= 1.06f + .06f * u; } for (auto& c : D.neck) { c.ty += .018f; c.by -= .02f; c.w *= 1.1f; } }
  // horns: out from a heavy boss, dipping, then sweeping up and in
  { vector<Tc> hn = {{{.738f, 1.012f, .010f}, .032f, .038f}, {{.748f, 1.010f, .070f}, .029f, .032f}, {{.770f, .990f, .135f}, .022f, .023f}, {{.805f, 1.000f, .188f}, .0175f, .018f}, {{.835f, 1.045f, .212f}, .0135f, .014f}, {{.838f, 1.105f, .202f}, .0090f, .0090f}, {{.818f, 1.150f, .172f}, .003f, .003f}};
    if (B) for (auto& t : hn) { t.a *= .9f; t.b *= .9f; } if (C) for (auto& t : hn) { t.c.y = 1.018f + (t.c.y - 1.018f) * 1.2f; t.c.z *= 1.12f; t.a *= 1.15f; t.b *= 1.15f; }
    D.parts.push_back(mk({tube(hn, {0, 1, 0}, P_HORN, 0, 1, {}), tube(hn, {0, 1, 0}, P_HORN, 0, 1, {}, true)}, HEAD, 1, P_HORN, .0045f));
    vector<Tc> er = {{{.695f, .972f, .050f}, .018f, .014f}, {{.672f, .968f, .090f}, .032f, .010f}, {{.645f, .952f, .140f}, .030f, .008f}, {{.622f, .930f, .180f}, .006f, .004f}};
    D.parts.push_back(mk({tube(er, {.2f, 1, 0}, P_EAR, 0, 1, {}), tube(er, {.2f, 1, 0}, P_EAR, 0, 1, {}, true)}, HEAD, 0, P_EAR, .005f));
    auto eye = [&](bool f) { return tube({{{.803f, .888f, .058f}, .016f, .015f}, {{.807f, .882f, .058f}, .016f, .015f}}, {0, 1, 0}, P_EYE, 0, 1, {}, f, 2); }; D.parts.push_back(mk({eye(false), eye(true)}, HEAD, 3, P_EYE, .0035f)); }
  D.walk = {.95f, .64f, .64f, .085f, .070f, 1.15f, .00f, .035f, .008f, .006f, 0}; D.run = {2.35f, .27f, .27f, .17f, .17f, 1.75f, .03f, .06f, .035f, .075f, .20f};
  D.standNeck = 0; D.standHead = 0; D.walkNeck = -.10f; D.runNeck = -.16f; D.runHead = .16f; D.grazeHead = -.42f; D.noseR = .035f; D.alertNeck = .20f; D.alertHead = .10f; D.tailWalk = .05f; D.tailRun = -.42f;
  S.m = buildHoof(D); S.nb = NBONE;
  // ---------- the coat ----------
  struct Pal { V3 body, back, belly, dark, stripe, beard, mane, leg, tan; float stripeK; } P;
  if (opt == 'B') P = {hex(0x75614d), hex(0x695644), hex(0x4a3b2e), hex(0x261f1b), hex(0x362a21), hex(0xe0d6c2), hex(0x231c19), hex(0x6e5238), hex(0x86663f), .75f};
  else if (opt == 'C') P = {hex(0x3d342f), hex(0x4b4039), hex(0x241f1c), hex(0x1b1817), hex(0x1e1a19), hex(0x1f1b1a), hex(0x1a1716), hex(0x382c24), hex(0x4f3d2c), .8f};
  else P = {hex(0x5e5a58), hex(0x6f6964), hex(0x35302e), hex(0x232126), hex(0x242226), hex(0x262327), hex(0x201d22), hex(0x5f4a38), hex(0x7a5c3e), 1.f};
  auto face = [](V3 p) { V2 d{std::cos(-1.02f), std::sin(-1.02f)}; return ((p.x - .722f) * d.x + (p.y - .962f) * d.y) / .455f; }; // 0 the crown .. 1 the muzzle
  auto isHead = [](int pr) { return pr == P_HEAD; };
  auto maneK = [face](V3 p, V3 n, int pr) { if (pr > P_HEAD || n.y < .05f || face(p) > .17f) return 0.f; return std::exp(-(p.z * p.z) / (.034f * .034f)) * sst(.10f, .28f, p.x); };
  auto beardK = [face](V3 p, V3 n, int pr) { if (pr > P_HEAD || n.y > .25f || p.x < .43f || p.y < .5f || (pr == P_HEAD && face(p) > .74f)) return 0.f; return std::exp(-(p.z * p.z) / (.040f * .040f)) * sst(.43f, .52f, p.x); };
  auto coat = [P, face, isHead, opt, maneK, beardK](V3 p, V3 n, int prim, float t, float r1) {
    float nz = fbm(p * 7.f), fine = vnoise(p * 40.f); V3 c = lerp(P.body, P.back, sst(.80f, .95f, p.y + nz * .05f)); c = lerp(c, P.belly, sst(.58f, .47f, p.y + nz * .03f) * (prim <= P_NECK ? 1.f : .4f));
    // brindle: dark bars down the neck, the shoulder and the front ribs
    { float fx = p.x + (p.y - .75f) * .28f + nz * .022f; float ph = fx * 88.f + 1.2f * vnoise(V3{p.x * 22, p.y * 9, 5}); float s = std::pow(.5f + .5f * std::sin(ph + 1.8f * vnoise(V3{p.x * 9, p.y * 5, 2})), 2.2f); float where = sst(-.18f, .12f, p.x) * sst(.50f, .66f, p.y) * (prim == P_HEAD ? 0.f : 1.f) * (prim == P_FN || prim == P_FF ? sst(.52f, .64f, p.y) : 1.f); where *= .65f + .35f * sst(.0f, .3f, p.x); c = lerp(c, P.stripe, clampf(s * 1.25f, 0, 1) * where * P.stripeK * .9f); }
    if (prim == P_FN || prim == P_FF || prim == P_HN || prim == P_HF) { c = lerp(c, P.leg, sst(.58f, .44f, p.y) * .85f); c = lerp(c, P.dark, sst(.13f, .05f, p.y) * .6f); }
    if (prim == P_TAIL) c = lerp(c, P.mane, sst(.3f, 1.2f, t));
    
    if (isHead(prim) || prim == P_EAR) { float f = face(p); V3 hc = lerp(P.dark, P.tan, prim == P_EAR ? .45f : std::exp(-(f - .20f) * (f - .20f) / .02f) * (opt == 'C' ? .25f : .55f) * sst(.03f, .055f, std::fabs(p.z))); c = lerp(lerp(c, hc, .0f), hc, prim == P_EAR ? 1.f : sst(-.12f, .12f, f)); }
    c = lerp(c, P.mane, sst(.2f, .55f, maneK(p, n, prim))); c = lerp(c, P.beard, sst(.2f, .55f, beardK(p, n, prim)));
    return c * (.92f + .12f * r1 + .08f * fine + .16f * nz);
  };
  S.surf = [coat, P, face](int mat, V3 p, V3 n, int prim, float t) { Surf s;
    if (mat == 1) { float b = .5f + .5f * std::sin(p.z * 230); s.col = lerp(hex(0x4a423c), hex(0x15120f), sst(1.0f, 4.5f, t)) * (.8f + .3f * b * sst(3.5f, 1.f, t)); s.spec = .22f; s.gloss = 28; return s; }
    if (mat == 3) { s.col = hex(0x120c08); s.spec = .35f; s.gloss = 60; return s; }
    if (p.y < .034f && (prim >= P_FN && prim <= P_HF)) { s.col = hex(0x1d1916); s.spec = .10f; s.gloss = 20; return s; }
    if (prim == P_HEAD && face(p) > .90f) { float ns = gauss(len(p - V3{.947f, .567f, std::copysign(.047f, p.z)}), .016f); s.col = hex(0x1a1718) * (1 - .8f * ns); s.spec = .05f; s.gloss = 14; return s; }
    s.col = coat(p, n, prim, t, .5f) * .55f; return s; };
  S.fur = [face, opt, B, C, maneK, beardK](V3 p, V3 n, int prim, float t) { Fur f; f.len = .0115f; f.lift = .20f; f.curl = .20f; f.clump = .16f; f.width = .85f; bool leg = prim >= P_FN && prim <= P_HF; if (C) { f.len = .021f; f.clump = .35f; }
    if (leg) { f.len = lerp(.010f, f.len, sst(.42f, .62f, p.y)); f.lift = .15f; if (p.y < .036f) f.len = 0; }
    if (prim == P_HEAD) { float a = face(p); f.len = a > .93f ? 0 : lerp(.010f, .005f, sst(.7f, .9f, a)); f.lift = .14f; }
    if (prim == P_EAR) { f.len = .016f; f.lift = .1f; }
    // the mane along the crest, falling; the beard from the chin to the brisket; the tail's switch
    { float m = maneK(p, n, prim); if (m > .2f) { f.len = lerp(.02f, C ? .135f : .105f, m) * sst(.06f, .34f, p.x); f.lift = C ? 1.1f : .80f; f.droop = C ? 1.0f : 1.8f; f.curl = .32f; f.dens = 3.2f; f.width = 1.1f; f.dir = {-.55f, .0f, p.z >= 0 ? 1.f : -1.f}; f.dirK = .75f; f.clump = .4f; } }
    { float m = beardK(p, n, prim); if (m > .15f) { f.len = lerp(.02f, B ? .145f : C ? .160f : .135f, sst(.1f, .8f, m)); f.lift = .55f; f.droop = 2.2f; f.dir = {-.3f, -1, 0}; f.dirK = .9f; f.dens = 3.4f; f.width = 1.1f; f.curl = .26f; f.clump = .4f; } }
    if (prim == P_TAIL) { f.len = lerp(.02f, .26f, sst(.8f, 3.2f, t)); f.lift = lerp(.05f, .16f, sst(1.f, 2.5f, t)); f.droop = .7f; f.dir = {-.08f, -1, 0}; f.dirK = .8f * sst(.8f, 2.f, t); f.dens = 1 + 10 * sst(1.f, 3.f, t); f.curl = .13f; f.width = 1.15f; }
    { float dx = p.x - .803f, dy = p.y - .888f; if (prim == P_HEAD && dx * dx + dy * dy < .0005f) f.len = 0; }
    return f; };
  S.furCol = [coat](V3 p, V3 n, int prim, float t, float r1, float r2) { return coat(p, n, prim, t, r1) * (.94f + .12f * r2); };
  S.tipK = [](V3, float r) { return 1.05f + .35f * r; }; S.strands = 120000;
  K.W = 2.15f; K.cx = .12f; K.gy = .50f; return K;
}

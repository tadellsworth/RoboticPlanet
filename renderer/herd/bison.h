// The bison. Units: the hump stands 1 high (in its fur), the ground at y = 0, facing +x.
#pragma once
#include "hoof.h"
static Kind makeBison(char opt) {
  Kind K; Hoofed& D = K.D; Species& S = K.S; const bool B = opt == 'B', C = opt == 'C';
  D.torso = { {-.655f, .640f, -.655f, .560f, .055f}, {-.610f, .700f, -.605f, .470f, .125f}, {-.510f, .742f, -.480f, .418f, .172f}, {-.370f, .752f, -.330f, .385f, .188f}, {-.210f, .790f, -.180f, .352f, .200f}, {-.060f, .842f, -.030f, .325f, .208f},
    {.060f, .928f, .100f, .308f, .206f}, {.165f, .968f, .230f, .312f, .196f}, {.270f, .955f, .360f, .345f, .180f}, {.380f, .900f, .470f, .420f, .155f}, {.480f, .820f, .555f, .520f, .110f} };
  D.neck = { {.250f, .940f, .360f, .380f, .165f}, {.390f, .890f, .480f, .420f, .155f}, {.500f, .825f, .560f, .480f, .135f}, {.585f, .775f, .620f, .545f, .115f} };
  headAxis(D, {.655f, .725f}, -1.10f, .400f, { {-.10f, .060f, .070f, .080f, 2}, {.06f, .082f, .110f, .104f, 2.2f}, {.24f, .086f, .128f, .108f, 2.3f}, {.44f, .078f, .112f, .088f, 2.3f}, {.62f, .070f, .086f, .068f, 2.4f}, {.80f, .064f, .066f, .062f, 2.6f}, {.93f, .056f, .056f, .062f, 2.6f}, {1.0f, .038f, .040f, .052f, 2.5f} });
  D.fore = { {.260f, .820f, .080f, .800f, .050f, .100f}, {.370f, .660f, .060f, .640f, .080f, .128f}, {.385f, .530f, .070f, .515f, .082f, .134f}, {.325f, .430f, .098f, .430f, .070f, .128f}, {.292f, .362f, .135f, .362f, .054f, .122f}, {.275f, .305f, .157f, .305f, .041f, .118f}, {.265f, .266f, .170f, .266f, .0350f, .115f},
    {.266f, .236f, .171f, .233f, .0360f, .114f}, {.254f, .196f, .180f, .196f, .0285f, .113f}, {.250f, .135f, .184f, .135f, .0250f, .112f}, {.257f, .082f, .180f, .074f, .0305f, .112f}, {.268f, .052f, .194f, .046f, .0270f, .113f}, {.290f, .032f, .196f, .028f, .0350f, .114f}, {.308f, -.004f, .198f, -.004f, .0400f, .115f} };
  D.hind = { {-.360f, .665f, -.555f, .650f, .060f, .092f}, {-.315f, .585f, -.645f, .580f, .092f, .112f}, {-.292f, .490f, -.645f, .490f, .086f, .122f}, {-.322f, .415f, -.610f, .420f, .062f, .120f}, {-.396f, .360f, -.588f, .370f, .045f, .114f}, {-.458f, .312f, -.590f, .330f, .0345f, .110f}, {-.498f, .268f, -.606f, .298f, .0345f, .110f},
    {-.514f, .222f, -.584f, .228f, .0265f, .110f}, {-.509f, .145f, -.558f, .145f, .0235f, .110f}, {-.494f, .080f, -.552f, .073f, .0300f, .110f}, {-.478f, .050f, -.529f, .044f, .0270f, .111f}, {-.454f, .030f, -.524f, .027f, .0340f, .112f}, {-.432f, -.004f, -.520f, -.004f, .0390f, .113f} };
  D.tail = { {{-.620f, .675f, 0}, .030f, .030f}, {{-.672f, .630f, 0}, .020f, .021f}, {{-.695f, .555f, 0}, .014f, .015f}, {{-.700f, .480f, 0}, .011f, .012f}, {{-.700f, .410f, 0}, .009f, .010f} };
  D.jLoinPel = {-.30f, .62f}; D.jLoinChest = {-.03f, .64f}; D.jN1 = {.36f, .66f}; D.jN2 = {.46f, .67f}; D.jN3 = {.545f, .665f}; D.jHead = {.625f, .675f}; D.jT1 = {-.640f, .655f}; D.jT2 = {-.690f, .57f}; D.jT3 = {-.700f, .48f};
  { V2 f[6] = {{.170f, .820f}, {.300f, .540f}, {.150f, .420f}, {.219f, .236f}, {.218f, .078f}, {.300f, .0f}}; std::copy(f, f + 6, D.F); V2 h[5] = {{-.460f, .610f}, {-.345f, .455f}, {-.562f, .288f}, {-.523f, .076f}, {-.438f, .0f}}; std::copy(h, h + 5, D.H); }
  D.bT = {{PEL, 0, 0}, {LOIN, 3.0f, 1.0f}, {CHEST, 5.2f, 1.1f}}; D.bN = {{CHEST, 0, 0}, {N1, .8f, .6f}, {N2, 1.7f, .5f}, {N3, 2.4f, .5f}}; D.bH = {{N3, 0, 0}, {HEAD, .5f, .6f}};
  D.bF = {{0, 0, 0}, {1, 2.0f, .7f}, {2, 3.3f, .7f}, {3, 7.0f, .45f}, {4, 10.0f, .4f}}; D.bHi = {{0, 0, 0}, {1, 3.0f, .9f}, {2, 6.0f, .5f}, {3, 9.0f, .4f}};
  D.bumps = { {{.190f, .680f, .185f}, {.10f, .15f, .06f}, -.3f, .016f}, {{.020f, .600f, .20f}, {.03f, .16f, .08f}, .15f, -.016f}, {{-.16f, .560f, .20f}, {.13f, .13f, .06f}, 0, .010f}, {{-.300f, .540f, .20f}, {.055f, .10f, .08f}, .35f, -.020f}, {{-.440f, .580f, .18f}, {.09f, .10f, .06f}, .1f, .022f}, {{-.420f, .690f, .16f}, {.06f, .035f, .05f}, .1f, .008f},
    {{-.560f, .500f, .13f}, {.022f, .11f, .05f}, .15f, -.014f}, {{-.635f, .600f, .07f}, {.03f, .05f, .04f}, 0, .012f}, {{.755f, .640f, .085f}, {.035f, .025f, .03f}, -1.1f, .012f}, {{.800f, .400f, .058f}, {.025f, .022f, .02f}, 0, .010f}, {{.812f, .372f, .058f}, {.012f, .012f, .015f}, 0, -.012f} };
  if (B) { for (auto& c : D.torso) { float u = gauss(c.tx - .17f, .24f); c.ty += .050f * u; } for (auto& c : D.neck) c.ty += .02f; for (auto& c : D.torso) c.w *= 1.03f; }
  if (C) { for (auto& c : D.torso) { float u = sst(-.15f, .15f, c.tx); c.by -= .01f * u; c.w *= 1.f + .06f * u; if (c.tx < -.1f) { float m = (c.ty + c.by) / 2; c.ty = lerp(c.ty, m, .05f); c.by = lerp(c.by, m, .07f); } } }
  { vector<Tc> hn = {{{.668f, .762f, .070f}, .034f, .036f}, {{.676f, .762f, .120f}, .030f, .032f}, {{.690f, .776f, .165f}, .023f, .024f}, {{.704f, .818f, .185f}, .015f, .015f}, {{.708f, .865f, .172f}, .0035f, .0035f}};
    if (B) for (auto& t : hn) t.c.y = .762f + (t.c.y - .762f) * 1.2f;
    D.parts.push_back(mk({tube(hn, {0, 1, 0}, P_HORN, 0, 1, {}), tube(hn, {0, 1, 0}, P_HORN, 0, 1, {}, true)}, HEAD, 1, P_HORN, .0045f));
    vector<Tc> er = {{{.640f, .705f, .085f}, .016f, .014f}, {{.625f, .695f, .125f}, .026f, .010f}, {{.605f, .675f, .160f}, .022f, .008f}, {{.592f, .655f, .180f}, .005f, .004f}};
    D.parts.push_back(mk({tube(er, {.2f, 1, 0}, P_EAR, 0, 1, {}), tube(er, {.2f, 1, 0}, P_EAR, 0, 1, {}, true)}, HEAD, 0, P_EAR, .005f));
    auto eye = [&](bool f) { return tube({{{.770f, .602f, .086f}, .014f, .014f}, {{.774f, .596f, .086f}, .014f, .014f}}, {0, 1, 0}, P_EYE, 0, 1, {}, f, 2); }; D.parts.push_back(mk({eye(false), eye(true)}, HEAD, 3, P_EYE, .0035f)); }
  D.walk = {.80f, .66f, .66f, .065f, .055f, 1.0f, .00f, .035f, .007f, .006f, 0}; D.run = {1.95f, .30f, .30f, .13f, .13f, 1.55f, .02f, .05f, .032f, .075f, .15f};
  D.walkNeck = -.04f; D.runNeck = -.06f; D.runHead = .10f; D.grazeHead = -.30f; D.noseR = .035f; D.alertNeck = .14f; D.alertHead = .10f; D.tailWalk = .02f; D.tailRun = -.8f;
  S.m = buildHoof(D); S.nb = NBONE;
  struct Pal { V3 hind, hback, belly, cape, capeTop, dark, leg; } P;
  if (opt == 'A') P = {hex(0x5e4430), hex(0x74573e), hex(0x3f2d21), hex(0x3a281d), hex(0x563c29), hex(0x2e231d), hex(0x33251c)};
  else if (opt == 'B') P = {hex(0x4a3628), hex(0x574030), hex(0x2c2019), hex(0x2e211a), hex(0x3d2c21), hex(0x211a17), hex(0x271c17)};
  else P = {hex(0x50382a), hex(0x5f4433), hex(0x31231b), hex(0x553d29), hex(0x7a5d3d), hex(0x2a1f19), hex(0x2c201a)};
  auto face = [](V3 p) { return ((p.x - .655f) * std::cos(-1.10f) + (p.y - .725f) * std::sin(-1.10f)) / .400f; };
  // how much of the shaggy cape grows at p: a ragged line behind the shoulder, everything ahead of it, and down the forelegs
  auto cape = [B](V3 p, int pr) { if (pr == P_HN || pr == P_HF || pr == P_TAIL) return 0.f; float e = (B ? -.10f : -.015f) + (p.y - .6f) * (B ? -.45f : -.42f) + .045f * vnoise(p * 14.f); return sst(e - .13f, e + .10f, p.x + .05f * vnoise(p * 34.f)); };
  auto tint = [B](V3 p, int pr) { if (pr == P_HN || pr == P_HF || pr == P_TAIL) return 0.f; float e = (B ? -.12f : -.05f) - (p.y - .6f) * .50f + .06f * vnoise(p * 9.f); return sst(e - .30f, e + .13f, p.x + .06f * vnoise(p * 30.f)); }; // (the colour deepens forward over a wider stretch than the wool)
  auto chap = [](V3 p, int pr) { return (pr == P_FN || pr == P_FF) ? sst(.235f, .30f, p.y) : 0.f; };
  auto coat = [P, face, tint, opt, C](V3 p, V3 n, int prim, float t, float r1) {
    float nz = fbm(p * 7.f), fine = vnoise(p * 30.f); V3 c = lerp(P.hind, P.hback, sst(.58f, .74f, p.y + nz * .05f)); c = lerp(c, P.belly, sst(.50f, .38f, p.y + nz * .04f));
    float k = tint(p, prim); V3 cp = lerp(P.cape, P.capeTop, sst(.62f, .92f, p.y + nz * .10f)); if (C) cp = lerp(cp, P.dark, sst(.62f, .44f, p.y + nz * .08f)); else cp = lerp(cp, P.dark, sst(.50f, .34f, p.y + nz * .05f) * .8f); c = lerp(c, cp, k);
    if (prim >= P_FN && prim <= P_HF) c = lerp(c, prim >= P_HN ? P.leg : P.dark, sst(.44f, .30f, p.y));
    if (prim == P_NECK) c = lerp(c, P.dark, sst(.42f, .56f, p.x) * (C ? .75f : .55f)); if (prim == P_HEAD || prim == P_EAR) { c = lerp(c, P.dark, .92f); c = lerp(c, P.cape * (C ? .45f : .85f), sst(.35f, .10f, face(p)) * .5f); }
    if (prim == P_TAIL) c = lerp(c, P.dark, sst(1.5f, 3.f, t));
    return c * (.90f + .16f * r1 + .10f * fine + .20f * nz); };
  S.surf = [coat, P, face](int mat, V3 p, V3 n, int prim, float t) { Surf s;
    if (mat == 1) { s.col = lerp(hex(0x3a332d), hex(0x100d0b), sst(1.0f, 3.5f, t)); s.spec = .20f; s.gloss = 26; return s; }
    if (mat == 3) { s.col = hex(0x120c08); s.spec = .35f; s.gloss = 60; return s; }
    if (p.y < .033f && prim >= P_FN && prim <= P_HF) { s.col = hex(0x1b1613); s.spec = .10f; s.gloss = 20; return s; }
    if (prim == P_HEAD && face(p) > .90f) { float ns = gauss(len(p - V3{.814f, .372f, std::copysign(.058f, p.z)}), .016f); s.col = hex(0x141011) * (1 - .8f * ns); s.spec = .07f; s.gloss = 14; return s; }
    s.col = coat(p, n, prim, t, .5f) * .5f; return s; };
  S.fur = [face, cape, chap, B, C](V3 p, V3 n, int prim, float t) { Fur f; f.len = B ? .026f : .0135f; f.lift = .22f; f.curl = B ? .45f : .25f; f.clump = B ? .35f : .22f; f.width = .9f; bool leg = prim >= P_FN && prim <= P_HF; float k = cape(p, prim);
    if (prim <= P_HEAD) { f.len = lerp(f.len, (B ? .058f : C ? .055f : .044f) * lerp(1.25f, .85f, sst(.4f, .9f, p.y)), k); f.lift = lerp(f.lift, .50f, k); f.curl = lerp(f.curl, .85f, k); f.clump = lerp(f.clump, .62f, k); f.droop = .7f * k; f.dens = 1 + k; }
    if (leg) { float c = chap(p, prim); f.len = lerp(.012f, prim <= P_FF ? (B ? .085f : .070f) : .016f, c); if (prim <= P_FF) { f.lift = lerp(.15f, .45f, c); f.droop = 1.3f * c; f.curl = lerp(.2f, .5f, c); f.clump = lerp(.2f, .5f, c); f.dens = 1 + c; } if (p.y < .034f) f.len = 0; }
    if (prim == P_HEAD) { float a = face(p); f.len = a > .95f ? 0 : lerp(.050f, .010f, sst(.10f, .60f, a)); f.lift = lerp(.6f, .2f, sst(.1f, .5f, a)); f.curl = lerp(.9f, .3f, sst(.1f, .5f, a)); f.droop = .6f;
      if (a < .22f && n.y > .1f) { f.len = B ? .090f : .075f; f.lift = 1.2f; f.dens = 2.4f; f.curl = 1.1f; f.dir = {.5f, .1f, 0}; f.dirK = .4f; } }
    // the beard: under the jaw and the throat
    if ((prim == P_HEAD || prim == P_NECK) && n.y < .1f && p.x > .50f && std::fabs(p.z) < .075f) { float a = face(p); float m = std::exp(-(p.z * p.z) / (.055f * .055f)) * sst(.50f, .60f, p.x) * (prim == P_HEAD ? sst(.92f, .74f, a) : 1.f); if (m > .15f) { f.len = lerp(.05f, B ? .20f : .165f, m); f.lift = .4f; f.droop = 2.f; f.dir = {-.15f, -1, 0}; f.dirK = .85f; f.dens = 3.f; f.curl = .4f; f.clump = .5f; } }
    if (prim == P_EAR) { f.len = .028f; f.lift = .3f; }
    if (prim == P_TAIL) { f.len = lerp(.014f, .12f, sst(2.f, 3.6f, t)); f.lift = .04f; f.droop = .5f; f.dir = {-.05f, -1, 0}; f.dirK = .9f * sst(1.5f, 3.f, t); f.dens = 1 + 8 * sst(2.f, 3.5f, t); f.curl = .1f; }
    { float dx = p.x - .770f, dy = p.y - .602f; if (prim == P_HEAD && dx * dx + dy * dy < .0004f) f.len = 0; }
    return f; };
  S.furCol = [coat](V3 p, V3 n, int prim, float t, float r1, float r2) { return coat(p, n, prim, t, r1) * (.92f + .16f * r2); };
  S.tipK = [cape](V3 p, float r) { return 1.1f + .5f * r; }; S.strands = 130000; S.look.rootDark = .30f; S.look.sunK = 3.3f;
  K.W = 2.05f; K.cx = .05f; K.gy = .42f; return K;
}

// The hoofed animals' rig: sculpt tables -> one skinned mesh; a pose solver (two- and three-bone legs whose joints fold
// together, the neck solved down to the grass); a lateral-sequence walk and a gallop with gathered and extended moments.
#pragma once
#include "render.h"
enum { PEL, LOIN, CHEST, N1, N2, N3, HEAD, T1, T2, T3, FN, FF = FN + 5, HN = FF + 5, HF = HN + 4, NBONE = HF + 4 };
enum { P_TORSO, P_NECK, P_HEAD, P_FN, P_FF, P_HN, P_HF, P_TAIL, P_EAR, P_HORN, P_EYE, P_EXTRA };
struct V2 { float x, y; };
struct Part { vector<Loft> L; int bone, mat, prim; float h; };
struct Hoofed {
  vector<Ctl> torso, neck, head, fore, hind; vector<Tc> tail; vector<Bump> bumps; vector<Part> parts; std::function<float(V3)> disp;
  V2 jLoinPel, jLoinChest, jN1, jN2, jN3, jHead, jT1, jT2, jT3; V2 F[6], H[5]; // F: scapula top, shoulder, elbow, carpus, fetlock, toe; H: hip, stifle, hock, fetlock, toe
  vector<BoneSpan> bT, bN, bH, bF, bHi; // spans by control index
  float kTorso = .06f, kNeck = .10f, kHead = .05f, kLeg = .05f, h = .0062f, footZ = 0;
  struct Gait { float S, dutyF, dutyH, liftF, liftH, flexF, x0F, x0H, bob, pitch, flex; } walk, run;
  float standNeck = 0, standHead = 0, walkNeck = 0, runNeck = 0, runHead = 0, grazeHead = -1.45f, alertNeck = .15f, alertHead = 0, noseR = .03f; V2 nose;
  float tailWalk = .05f, tailRun = -.6f; float hunch = 0;
};
// one skin over the lofts, weighted to the bones of the nearest ones (NB bones), and the rigid parts after it
static Mesh skinLofts(const Sculpt& S, const vector<Part>& parts, int NB, V3 lo, V3 hi, float h) {
  Mesh M; nets([&](V3 p) { return S.eval(p); }, lo, hi, h, M.v, M.f); size_t N = M.v.size(); normals(M.v, M.f, M.n);
  M.mat.assign(N, 0); M.tpar.assign(N, 0); M.prim.assign(N, 0); M.comb.assign(N, {}); vector<vector<float>> W(N, vector<float>(NB, 0.f));
  auto wk = [&](size_t i0, size_t i1) { for (size_t i = i0; i < i1; i++) { V3 p = M.v[i]; float d[12], t[12], dm = 1e9; V3 ax[12]; int bi = 0; for (size_t l = 0; l < S.L.size(); l++) { d[l] = S.L[l].eval(p, &t[l], &ax[l]); if (d[l] < dm) { dm = d[l]; bi = (int)l; } }
    float sum = 0; V3 cb; for (size_t l = 0; l < S.L.size(); l++) { float w = std::exp(-(d[l] - dm) / .018f); if (w < 1e-3f) continue; vector<float> bw(NB, 0.f); S.L[l].boneW(t[l], bw.data()); for (int b = 0; b < NB; b++) W[i][b] += bw[b] * w; sum += w; cb += ax[l] * (S.L[l].comb * w); }
    for (auto& w : W[i]) w /= sum; M.prim[i] = S.L[bi].id; M.tpar[i] = t[bi]; M.comb[i] = norm(cb); } };
  { std::thread t1(wk, 0, N / 2), t2(wk, N / 2, N); t1.join(); t2.join(); }
  // smooth the weights and the combing over the skin
  vector<vector<int>> nb(N); for (size_t i = 0; i < M.f.size(); i += 3) for (int k = 0; k < 3; k++) nb[M.f[i + k]].push_back(M.f[i + (k + 1) % 3]);
  for (int it = 0; it < 14; it++) { auto W2 = W; auto C2 = M.comb; for (size_t i = 0; i < N; i++) { if (nb[i].empty()) continue; for (int b = 0; b < NB; b++) { float s = 0; for (int j : nb[i]) s += W[j][b]; W2[i][b] = lerp(W[i][b], s / nb[i].size(), .6f); } V3 c; for (int j : nb[i]) c += M.comb[j]; C2[i] = norm(lerp(M.comb[i], norm(c), .5f)); } W.swap(W2); M.comb.swap(C2); }
  M.w.resize(N); M.b.resize(N); for (size_t i = 0; i < N; i++) { vector<int> id(NB); for (int b = 0; b < NB; b++) id[b] = b; std::partial_sort(id.begin(), id.begin() + 4, id.end(), [&](int a, int b) { return W[i][a] > W[i][b]; }); float s = 0; for (int k = 0; k < 4; k++) s += W[i][id[k]]; for (int k = 0; k < 4; k++) { M.b[i][k] = id[k]; M.w[i][k] = W[i][id[k]] / s; } }
  for (auto& P : parts) { Sculpt Q; Q.ground = false; Q.L = P.L; V3 lo{1e9, 1e9, 1e9}, hi{-1e9, -1e9, -1e9}; for (auto& l : P.L) { lo = {min(lo.x, l.lo.x), min(lo.y, l.lo.y), min(lo.z, l.lo.z)}; hi = {max(hi.x, l.hi.x), max(hi.y, l.hi.y), max(hi.z, l.hi.z)}; } V3 e{P.h * 3, P.h * 3, P.h * 3}; vector<V3> v, n; vector<int> f; nets([&](V3 p) { return Q.eval(p); }, lo - e, hi + e, P.h, v, f); normals(v, f, n); int o = (int)M.v.size();
    for (size_t i = 0; i < v.size(); i++) { M.v.push_back(v[i]); M.n.push_back(n[i]); M.mat.push_back(P.mat); M.prim.push_back(P.prim); float dm = 1e9, t = 0, tm = 0; V3 ax, am; for (auto& l : P.L) { float d = l.eval(v[i], &t, &ax); if (d < dm) { dm = d; tm = t; am = ax; } } M.tpar.push_back(tm); M.comb.push_back(am); M.b.push_back({P.bone, 0, 0, 0}); M.w.push_back({1, 0, 0, 0}); } for (int x : f) M.f.push_back(x + o); }
  return M;
}
static Mesh buildHoof(Hoofed& D) {
  Sculpt S; S.disp = D.disp; S.B = D.bumps;
  S.L.push_back(sideLoft(D.torso, P_TORSO, D.kTorso, -1, D.bT)); S.L.push_back(sideLoft(D.neck, P_NECK, D.kNeck, -1, D.bN)); S.L.push_back(sideLoft(D.head, P_HEAD, D.kHead, -1, D.bH));
  auto shift = [](vector<BoneSpan> b, int o) { for (auto& x : b) x.bone += o; return b; };
  S.L.push_back(sideLoft(D.fore, P_FN, D.kLeg, 1, shift(D.bF, FN))); S.L.push_back(sideLoft(D.fore, P_FF, D.kLeg, 1, shift(D.bF, FF), true)); S.L.push_back(sideLoft(D.hind, P_HN, D.kLeg, 1, shift(D.bHi, HN))); S.L.push_back(sideLoft(D.hind, P_HF, D.kLeg, 1, shift(D.bHi, HF), true));
  if (!D.tail.empty()) S.L.push_back(tube(D.tail, {1, 0, 0}, P_TAIL, .06f, 1, {{PEL, 0, 0}, {T1, .6f, .5f}, {T2, 2, .6f}, {T3, 3, .6f}}));
  return skinLofts(S, D.parts, NBONE, {-1.0f, -.02f, -.42f}, {1.5f, 1.95f, .42f}, D.h);
}
struct Kind { Hoofed D; Species S; float W, cx, gy; }; // the frame's width, the x at its centre, how far the ground is below its centre (along the view's up)
static inline float ang(V2 a, V2 b) { return std::atan2(b.y - a.y, b.x - a.x); }
static inline float dist(V2 a, V2 b) { return std::hypot(a.x - b.x, a.y - b.y); }
static inline V2 at(V2 a, float an, float l) { return {a.x + std::cos(an) * l, a.y + std::sin(an) * l}; }
static inline V2 xf(const M34& m, V2 p) { V3 q = apply(m, {p.x, p.y, 0}); return {q.x, q.y}; }
static M34 seg(V2 bindA, V2 bindB, V2 a, V2 b) { return about({a.x, a.y, 0}, rotZ(ang(a, b) - ang(bindA, bindB)), {bindA.x, bindA.y, 0}); }
struct Foot { float dx = 0, y = 0, pitch = 0, flex = 0; };
struct PoseP { float dx = 0, dy = 0, pitch = 0, flex = 0, neck[3] = {0, 0, 0}, head = 0, yaw = 0, tail[3] = {0, 0, 0}; Foot f[4]; }; // feet: fore near, fore far, hind near, hind far
static Foot step(float u, float S, float duty, float lift, float flexK, bool fore, bool run) {
  Foot f; u -= std::floor(u); float half = S * duty * .5f;
  if (u < duty) { float s = u / duty; f.dx = half * (1 - 2 * s); float h = max(0.f, (s - .72f) / .28f); f.pitch = -(run ? .75f : .6f) * h * h; float l = max(0.f, 1 - s / .12f); f.pitch += .10f * l * (run ? 1.4f : 1); return f; }
  float s = (u - duty) / (1 - duty), e = s * s * (3 - 2 * s); e = lerp(e, s, -.15f); f.dx = -half + 2 * half * e + (run ? .10f * S * .25f : .02f) * std::sin(PI * s) * s; f.y = lift * std::pow(max(1e-6f, std::sin(PI * std::pow(s, .85f))), 1.1f);
  float p0 = run ? -.75f : -.6f, pk = fore ? (run ? -2.0f : -1.35f) : (run ? -1.7f : -1.0f); f.pitch = s < .3f ? lerp(p0, pk, sst(0, .3f, s)) : lerp(pk, .12f, sst(.3f, .92f, s)); f.flex = flexK * std::pow(max(1e-6f, std::sin(PI * min(1.f, s / .9f))), 1.3f); return f;
}
static void legs(const Hoofed& D, Pose& P, const PoseP& q) {
  const M34 Ch = P.M[CHEST], Pe = P.M[PEL];
  for (int far = 0; far < 2; far++) {
    { const V2* J = D.F; int B = far ? FF : FN; const Foot& f = q.f[far]; V2 toe{J[5].x + f.dx, J[5].y + f.y}; M34 pa = about({toe.x, toe.y, 0}, rotZ(f.pitch), {J[5].x, J[5].y, 0}); V2 fet = xf(pa, J[4]);
      V2 sc = xf(Ch, J[0]); float bodyA = std::atan2(Ch.r[3], Ch.r[0]); float swing = clampf((fet.x - (sc.x + J[4].x - J[0].x)) / dist(J[0], J[4]), -1, 1); float a = dist(J[1], J[2]), r = dist(J[2], J[3]), c = dist(J[3], J[4]);
      float base = ang(J[0], J[1]) + bodyA; float bendBind = 0; { float x = ang(J[2], J[3]) - ang(J[3], J[4]); bendBind = x; } float fl = f.flex; V2 sh; float D2 = 0, low = 0, ex = 0;
      for (int it = 0; it < 24; it++) { sh = at(sc, base + swing * .42f + fl * .10f + ex, dist(J[0], J[1])); D2 = dist(sh, fet); float k = bendBind + fl; low = std::sqrt(max(1e-6f, r * r + c * c + 2 * r * c * std::cos(k))); if (D2 > (a + low) * .996f) { if (fl > 0) fl = max(0.f, fl - .08f); else ex += (fet.x > sc.x ? .02f : -.02f); } else if (D2 < std::fabs(low - a) + .02f) fl += .1f; else break; }
      D2 = min(D2, (a + low) * .996f); float th = std::acos(clampf((a * a + D2 * D2 - low * low) / (2 * a * D2), -1, 1)); float dir = ang(sh, fet); V2 el = at(sh, dir - th, a); // the elbow behind
      float k = bendBind + fl; float ga = std::atan2(c * std::sin(k), r + c * std::cos(k)); float chord = ang(el, fet); V2 ca = at(el, chord + ga, r); // the knee ahead of the chord, the cannon folding back
      P.M[B] = seg(J[0], J[1], sc, sh); P.M[B + 1] = seg(J[1], J[2], sh, el); P.M[B + 2] = seg(J[2], J[3], el, ca); P.M[B + 3] = seg(J[3], J[4], ca, fet); P.M[B + 4] = pa; }
    { const V2* J = D.H; int B = far ? HF : HN; const Foot& f = q.f[2 + far]; V2 toe{J[4].x + f.dx, J[4].y + f.y}; M34 pa = about({toe.x, toe.y, 0}, rotZ(f.pitch), {J[4].x, J[4].y, 0}); V2 fet = xf(pa, J[3]); V2 hip = xf(Pe, J[0]); float l0 = dist(J[0], J[1]), l1 = dist(J[1], J[2]), l2 = dist(J[2], J[3]);
      float a0 = ang(J[0], J[1]), a1 = ang(J[1], J[2]), a2 = ang(J[2], J[3]); float s0 = a1 - a0, h0 = a2 - a1; while (s0 > PI) s0 -= TAU; while (s0 < -PI) s0 += TAU; while (h0 > PI) h0 -= TAU; while (h0 < -PI) h0 += TAU; // stifle folds one way, hock the other
      auto chain = [&](float t, V2* o) { V2 p{0, 0}; o[0] = p; float A = 0; o[1] = at(p, A, l0); A += s0 * (1 + t * .95f); o[2] = at(o[1], A, l1); A += h0 * (1 + t * 1.10f); o[3] = at(o[2], A, l2); return dist(o[0], o[3]); };
      float want = dist(hip, fet), lo = -.93f, hi = 1.6f; V2 o[4]; for (int it = 0; it < 40; it++) { float m = (lo + hi) / 2; if (chain(m, o) > want) lo = m; else hi = m; } chain((lo + hi) / 2, o); float turn = ang(hip, fet) - ang(o[0], o[3]); auto R = [&](V2 p) { float c = std::cos(turn), s = std::sin(turn); return V2{hip.x + p.x * c - p.y * s, hip.y + p.x * s + p.y * c}; }; V2 st = R(o[1]), hk = R(o[2]), ft = R(o[3]);
      P.M[B] = seg(J[0], J[1], hip, st); P.M[B + 1] = seg(J[1], J[2], st, hk); P.M[B + 2] = seg(J[2], J[3], hk, ft); P.M[B + 3] = pa; }
  }
}
static Pose solve(const Hoofed& D, const PoseP& q) {
  Pose P; P.M.resize(NBONE); auto J = [](V2 v) { return V3{v.x, v.y, 0}; };
  M34 body = about(V3{q.dx, .7f + q.dy, 0}, rotZ(q.pitch), {0, .7f, 0}); P.M[LOIN] = body; P.M[PEL] = mul(body, about(J(D.jLoinPel), rotZ(q.flex), J(D.jLoinPel))); P.M[CHEST] = mul(body, about(J(D.jLoinChest), rotZ(-q.flex * .8f), J(D.jLoinChest)));
  auto ch = [&](int b, int par, V2 j, float a) { P.M[b] = mul(P.M[par], about(J(j), rotZ(a), J(j))); };
  ch(N1, CHEST, D.jN1, q.neck[0]); ch(N2, N1, D.jN2, q.neck[1]); ch(N3, N2, D.jN3, q.neck[2]); P.M[HEAD] = mul(P.M[N3], about(J(D.jHead), mul(rotY(q.yaw), rotZ(q.head)), J(D.jHead)));
  ch(T1, PEL, D.jT1, q.tail[0]); ch(T2, T1, D.jT2, q.tail[1]); ch(T3, T2, D.jT3, q.tail[2]); legs(D, P, q); return P;
}
static float worldAng(const M34& m) { return std::atan2(m.r[3], m.r[0]); }
static void neckTo(const Hoofed& D, PoseP& q, float total, float headWorld) { const float k[3] = {.46f, .32f, .22f}; for (int i = 0; i < 3; i++) q.neck[i] = total * k[i]; q.head = headWorld - total - q.pitch + q.flex * .8f; (void)D; }
static Pose poseOf(const Hoofed& D, const string& name) {
  PoseP q; int k = 0; string a = name; size_t i = a.find_first_of("0123456789"); if (i != string::npos) { k = atoi(a.c_str() + i); a = a.substr(0, i); }
  auto foot = [&](int w, float ph, const Hoofed::Gait& G, bool run) { bool fore = w < 2; Foot f = step(ph, G.S, fore ? G.dutyF : G.dutyH, fore ? G.liftF : G.liftH, G.flexF, fore, run); f.dx += fore ? G.x0F : G.x0H; q.f[w] = f; };
  if (a == "walk") { float p = k / 12.f; const auto& G = D.walk; foot(2, p, G, false); foot(0, p - .27f, G, false); foot(3, p - .5f, G, false); foot(1, p - .77f, G, false);
    q.dy = -.006f + G.bob * std::cos(2 * TAU * (p - .10f)); q.pitch = G.pitch * std::sin(2 * TAU * (p + .05f)); float nod = .035f * std::sin(2 * TAU * (p - .02f)); neckTo(D, q, D.walkNeck + nod, D.walkNeck * .3f + D.standHead - nod * .5f); q.tail[0] = D.tailWalk; q.tail[1] = .10f * std::sin(TAU * p); q.tail[2] = .16f * std::sin(TAU * p - .8f); }
  else if (a == "run") { float p = k / 12.f; const auto& G = D.run; foot(2, p, G, true); foot(3, p - .11f, G, true); foot(0, p - .44f, G, true); foot(1, p - .56f, G, true);
    q.dy = G.bob * std::cos(TAU * (p - .93f)) + .01f; q.pitch = G.pitch * std::cos(TAU * (p - .10f)); q.flex = G.flex * std::cos(TAU * (p - .95f)); float nod = .10f * std::cos(TAU * (p - .40f)); neckTo(D, q, D.runNeck - nod, D.runHead - nod * .6f); q.tail[0] = D.tailRun; q.tail[1] = -.12f + .20f * std::sin(TAU * p); q.tail[2] = -.1f + .25f * std::sin(TAU * p - .9f); }
  else { bool gr = a == "graze" || a == "chew"; bool look = a == "alert"; q.f[0].dx = gr ? .10f : .02f; q.f[1].dx = gr ? -.09f : -.05f; q.f[2].dx = -.03f; q.f[3].dx = .08f; for (int j = 0; j < 4; j++) q.f[j].y = 0;
    if (gr) { q.dy = -.012f; q.pitch = -.035f - D.hunch; float lo = -2.9f, hi = 0; float hw = D.grazeHead + (a == "chew" ? .16f : 0); float want = a == "chew" ? .085f : D.noseR; for (int it = 0; it < 30; it++) { float m = (lo + hi) / 2; neckTo(D, q, m, hw); Pose P = solve(D, q); V2 n = xf(P.M[HEAD], D.nose); if (n.y > want) hi = m; else lo = m; } if (a == "chew") q.tail[1] = .25f; }
    else if (look) { neckTo(D, q, D.alertNeck, D.alertHead); q.tail[0] = .04f; }
    else { neckTo(D, q, D.standNeck, D.standHead); q.tail[0] = .02f; } }
  return solve(D, q);
}
// a head along its own axis from the crown o (angle a, length L): rows {t, forehead side, jaw side, half width, squareness}
static void headAxis(Hoofed& D, V2 o, float a, float L, const vector<std::array<float, 5>>& T) { V2 d{std::cos(a), std::sin(a)}, n{-d.y, d.x}; for (auto& t : T) { V2 c{o.x + d.x * L * t[0], o.y + d.y * L * t[0]}; D.head.push_back({c.x + n.x * t[1], c.y + n.y * t[1], c.x - n.x * t[2], c.y - n.y * t[2], t[3], 0, t[4]}); } D.nose = {o.x + d.x * L * 1.05f, o.y + d.y * L * 1.05f}; }
static Part mk(vector<Loft> L, int bone, int mat, int prim, float h) { Part p; p.L = L; p.bone = bone; p.mat = mat; p.prim = prim; p.h = h; return p; }

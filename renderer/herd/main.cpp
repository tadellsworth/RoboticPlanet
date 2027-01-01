// herd <gnu|bison|doe|stag|boar|rooster|hen|gator|swimmer> <A|B|C> <outdir> <px a frame> <supersample> <strands x> <frame> [frame ...] [-- <outdir> <px> <ss> <strands x> <frame> ...]
// writes <outdir>/<kind>-<opt>-<frame>.raw (width, height, RGBA); several sizes in one go share the sculpt
#include "gnu.h"
#include "bison.h"
#include "deer.h"
#include "gator.h"
#include "boar.h"
#include "fowl.h"
#include <chrono>
int main(int c, char** v) {
  string kind = v[1]; char opt = v[2][0]; auto t0 = std::chrono::steady_clock::now(); auto T = [&] { return std::chrono::duration<float>(std::chrono::steady_clock::now() - t0).count(); }; const bool swim = kind == "swimmer", fowl = kind == "rooster" || kind == "hen", top = swim || kind == "gator"; const float el = .42f;
  Gator G; Kind K; if (top) G = makeGator(opt); else K = fowl ? makeFowl(kind == "hen") : kind == "gnu" ? makeGnu(opt) : kind == "bison" ? makeBison(opt) : kind == "boar" ? makeBoar(opt) : makeDeer(opt, kind == "stag"); Species& S = top ? G.S : K.S; if (swim) S.level = [&G](V3 p) { return gatorLevel(G, p); }; int base = S.strands; fprintf(stderr, "%s %c %zu verts %.1fs\n", kind.c_str(), opt, S.m.v.size(), T());
  for (int a = 3; a < c;) { string out = v[a]; int px = atoi(v[a + 1]), ss = atoi(v[a + 2]); float hs = atof(v[a + 3]); int e = a + 4; while (e < c && string(v[e]) != "--") e++; if (!top) { S.strands = (int)(base * hs); plant(S); }
    std::atomic<int> job{a + 4}; vector<std::thread> th; for (int k = 0; k < 2; k++) th.emplace_back([&] { int i; while ((i = job++) < e) { Pose P = swim ? gatorSwim(G, v[i]) : top ? gatorPose(G, v[i]) : fowl ? fowlPose(v[i]) : poseOf(K.D, v[i]); float W = top ? G.W : K.W; Cam cam = top ? lookCam({0, -1, 0}, {0, 0, -1}, G.cx, 0, px * ss / W, px * ss, px * ss) : lookCam({0, -std::sin(el), -std::cos(el)}, {0, 1, 0}, K.cx, K.gy * std::cos(el), px * ss / W, px * ss, px * ss); Img I = render(S, P, cam, 1.25f * ss * px / 900.f, !top); writeRGBA(I, ss, S.look, out + "/" + kind + "-" + opt + "-" + v[i] + ".raw"); } });
    for (auto& t : th) t.join(); a = e + 1; }
  fprintf(stderr, "done %.1fs\n", T()); if (!top) printf("%s %c frame %.3f units, anchor %.4f %.4f\n", kind.c_str(), opt, K.W, .5f - K.cx / K.W, .5f + K.gy * std::cos(el) / K.W);
}

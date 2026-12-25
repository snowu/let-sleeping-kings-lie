// Paints the three pictures in the king's gallery. Each is a scene built from solid
// shapes, lit by one sun and an open sky with the light bouncing as it would, and then
// worked over with fine strokes that keep to the edges.
//   g++ -O3 -march=native -ffast-math -pthread paint.cpp -o paint && ./paint vault 900 48 out.ppm
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>
#include <vector>
#include <atomic>
using namespace std;
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline float len2(float a, float b) { return sqrtf(a * a + b * b); }
static inline V norm(V a) { return a * (1 / max(1e-9f, len(a))); }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float clampf(float x, float a = 0, float b = 1) { return min(b, max(a, x)); }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline V mix(V a, V b, float t) { return a + (b - a) * t; }
static inline float ss(float a, float b, float x) { float t = clampf((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static inline float smin(float a, float b, float k) { float h = max(k - fabsf(a - b), 0.f) / k; return min(a, b) - h * h * k * .25f; }
static inline float rep(float x, float s) { return x - s * roundf(x / s); }
static inline float hashi(int x, int y, int z) { uint32_t h = x * 374761393u + y * 668265263u + z * 2147483647u + 1274126177u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return (h & 0xffffff) / 16777216.f; }
static float noise(V p) {
  int x = (int)floorf(p.x), y = (int)floorf(p.y), z = (int)floorf(p.z); float u = p.x - x, v = p.y - y, w = p.z - z;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  auto l = [&](int j, int k) { return mixf(hashi(x, y + j, z + k), hashi(x + 1, y + j, z + k), u); };
  return mixf(mixf(l(0, 0), l(1, 0), v), mixf(l(0, 1), l(1, 1), v), w);
}
static float fbm(V p, int o) { float s = 0, a = .5f; for (int i = 0; i < o; i++) { s += a * noise(p); p = {p.x * 1.6f + p.z * 1.2f + 7.1f, p.y * 2.03f + 3.3f, p.z * 1.6f - p.x * 1.2f + 1.7f}; a *= .5f; } return s; }
static inline float box(V p, V b) { V q = {fabsf(p.x) - b.x, fabsf(p.y) - b.y, fabsf(p.z) - b.z}; return len({max(q.x, 0.f), max(q.y, 0.f), max(q.z, 0.f)}) + min(max(q.x, max(q.y, q.z)), 0.f); }
static inline float cyl(V p, float r, float h) { float a = len2(p.x, p.z) - r, b = fabsf(p.y) - h; return min(max(a, b), 0.f) + len2(max(a, 0.f), max(b, 0.f)); }
static inline float seg(V p, V a, V b, float r) { V pa = p - a, ba = b - a; return len(pa - ba * clampf(dot(pa, ba) / dot(ba, ba))) - r; }
// A cone or pyramid standing on y = 0. `sq` makes it four-sided.
static inline float spire(V p, float r, float h, int sides) {
  float q = sides == 4 ? max(fabsf(p.x), fabsf(p.z)) : sides == 8 ? max(max(fabsf(p.x), fabsf(p.z)), (fabsf(p.x) + fabsf(p.z)) * .7071f) : len2(p.x, p.z);
  float c = h / len2(r, h); return max((q - r * (1 - p.y / h)) * c, -p.y);
}
// Inside a pointed arch: straight to `spring`, then two arcs.
static inline float arch(float x, float y, float w, float k = 1.5f) { x = fabsf(x); if (y < 0) return x - w; float R = w * k; return len2(x + R - w, y) - R; }
struct Hit { float d; int m; };
static inline void add(Hit &h, float d, int m) { if (d < h.d) h = {d, m}; }
enum { STONE = 1, FLOOR, GOLD, RED, ROOF, LEAF, GRASS, WATER, DARK, WOOD, FLESH, BLUE, ROCK, BRONZE, IRON, PATH, PALE, GLASS, OCHRE, HAIR, GREEN, FIRE, LILY };
static int scene = 0;
static V SUN, SUNC;

// A guard, seen from far off: long cloak, hood, crown of points, halberd.
static void figure(Hit &h, V p, V at, float turn, int cloak) {
  p = p - at; if (len2(p.x, p.z) > 2.5f || p.y > 4 || p.y < -1) { add(h, max(len2(p.x, p.z) - 1.6f, max(p.y - 3.2f, -p.y - 1)) + .3f, cloak); return; }
  float c = cosf(turn), s = sinf(turn); p = {p.x * c - p.z * s, p.y, p.x * s + p.z * c};
  // Tall and gaunt, in one long worn cloak that the wind has got hold of.
  float y = clampf(p.y / 1.6f), low = 1 - y, gust = low * low * (.3f + .05f * sinf(p.y * 4)); V k = {p.x + gust, p.y, p.z + gust * .35f};
  float a = atan2f(k.z, k.x), deep = .012f + .075f * powf(low, 1.1f);
  float fold = deep * (sinf(a * 5 + sinf(p.y * 1.3f + a) * 1.1f) * .55f + sinf(a * 11 + p.y * 1.2f + 1) * .3f + sinf(a * 23 + sinf(p.y * 2.1f) * 2) * .12f);
  float prof = .205f + .15f * powf(low, 1.25f) - .02f * exp(-(y - .58f) * (y - .58f) * 40); if (y > .8f) prof *= sqrtf(max(.02f, 1 - powf((y - .8f) / .21f, 2.2f)));
  float hem = .05f + .07f * sinf(a * 3 + 1) + .04f * sinf(a * 13) + .025f * sinf(a * 29), q = len2(k.x, k.z * 1.25f);
  add(h, max((q - prof - fold) * .55f, max(p.y - 1.6f, (hem - p.y) * .6f)), cloak);
  // Shoulders, slack under the cloth, and the arm that holds the spear.
  { float sh = smin(seg(p, {-.17f, 1.4f, 0}, {.17f, 1.4f, 0}, .105f), seg(p, {.17f, 1.36f, -.02f}, {.29f, 1.1f, -.07f}, .05f), .09f); sh = smin(sh, seg(p, {.3f, 1.12f, -.07f}, {.39f, 1.24f, -.11f}, .038f), .05f); add(h, (sh + .008f * sinf(p.y * 34 + p.x * 20)) * .8f, cloak); add(h, seg(p, {.39f, 1.24f, -.12f}, {.4f, 1.3f, -.12f}, .034f), DARK); }
  // A deep hood, its point fallen back.
  V d = p - V{0, 1.62f, .01f}; float hood = (len({d.x * 1.38f, d.y * (d.y > 0 ? .78f : .74f), d.z * .95f}) - .128f - .006f * sinf(d.y * 40 + d.x * 14)) * .75f;
  hood = smin(hood, seg(p, {0, 1.74f, .05f}, {.03f, 1.46f, .19f}, .03f), .07f); hood = smin(hood, seg(p, {0, 1.46f, .02f}, {0, 1.4f, .02f}, .1f), .11f);
  hood = max(hood, -(len((p - V{0, 1.61f, -.14f}) * V{1.2f, .85f, 1}) - .1f)); add(h, hood, cloak); add(h, len(p - V{0, 1.6f, -.01f}) - .08f, DARK);
  // A thin crown of old bronze thorns.
  for (int i = 0; i < 9; i++) { float t = (i / 8.f - .5f) * 2.0f, l = .235f + .055f * ((i * 5) % 3) * .5f - fabsf(i - 4.f) * .012f; add(h, max(seg(p, {sinf(t) * .1f, 1.65f + cosf(t) * .1f, .03f}, {sinf(t) * l, 1.65f + cosf(t) * l, .04f}, .0042f), -1.f), IRON); }
  add(h, seg(p, {.4f, 0, -.12f}, {.4f, 2.45f, -.12f}, .016f), WOOD); { V k = p - V{.4f, 2.66f, -.12f}; add(h, max(fabsf(k.x) + .05f * fabsf(k.y) * 5 * (k.y > 0 ? 1.f : .6f) - .06f, fabsf(k.z) - .01f) * .8f, IRON); add(h, seg(p, {.28f, 2.44f, -.12f}, {.52f, 2.44f, -.12f}, .014f), IRON); }
}
static void crownAt(Hit &h, V p, float R) {
  float r = len2(p.x, p.z), a = atan2f(p.z, p.x), s = 6.2832f / 8, i = roundf(a / s), t = a - i * s; int even = ((int)i & 1) == 0;
  if (r > R * 2.2f || p.y > R * 3 || p.y < -R) { add(h, max(r - R * 1.4f, max(p.y - R * 2.4f, -p.y)) + R * .1f, GOLD); return; }
  float flare = R * (1 + p.y / R * .16f), top = R * .5f + max(0.f, 1 - fabsf(t) / (s * .42f)) * R * (even ? 1.35f : .8f);
  add(h, max(fabsf(r - flare) - R * .035f, max(-p.y, p.y - top)) * .55f, GOLD);
  for (float y : {.05f, .42f}) add(h, len2(r - R * (1 + y * .16f) - R * .03f, p.y - R * y) - R * .055f, GOLD);
  float c = cosf(i * s), n = sinf(i * s); V tip = {c * R * (even ? 1.32f : 1.24f), R * (even ? 1.9f : 1.35f), n * R * (even ? 1.32f : 1.24f)}; add(h, len(p - tip) - R * .1f, even ? PALE : GOLD);
  V g = {c * R * 1.06f, R * .24f, n * R * 1.06f}; add(h, len(p - g) - R * .1f, even ? RED : BLUE);
}

// 1. The Old Vault: a treasury like a cathedral, at noon.
static Hit vault(V p) {
  Hit h = {p.y, FLOOR}; const float B = 6; float z = rep(p.z - 12, B), ze = rep(p.z - 9, B), ax = fabsf(p.x);
  float nave = arch(p.x, p.y - 9, 4.5f, 1.35f), cell = max(arch(z, p.y - 9, 2.95f, 1.6f), ax - 4.7f), arcade = max(arch(z, p.y - 4.6f, 2.15f, 1.4f), ax - 10), aisle = max(max(arch(ax - 7.6f, p.y - 4.9f, 2.4f, 1.3f), 0.f + 5.2f - ax), -99.f);
  float win = max(max(arch(z, p.y - 11.7f, 1.15f, 1.7f), 9.5f - p.y), 4 - ax), in = min(min(nave, cell), min(arcade, min(aisle, win)));
  float back = max(max(arch(p.x, p.y - 9.2f, 2.3f, 1.6f), 3.6f - p.y), 38 - p.z);
  float solid = -min(max(in, p.z - 39), back); if (p.y > 9.6f && ax > 5.6f) solid = max(solid, 5.6f - ax); if (p.y > 15) solid = max(solid, .5f);
  // The roof over the aisles is under the windows, and all is open beyond them.
  if (ax > 5.5f && p.y > 9) solid = max(min(p.y - 9, 20.f), 5.5f - ax);
  if (p.y < 14) solid = max(solid, p.z - 39.6f);
  add(h, solid * .8f, STONE);
  float shaft = 1e9; { V c = {ax - 4.55f, p.y, ze}; shaft = min(cyl(c - V{0, 5, 0}, .62f, 5), box(c - V{0, .25f, 0}, {.95f, .25f, .95f}) - .02f);
    for (int k = -1; k <= 1; k++) shaft = min(shaft, len2(c.x + .58f, c.z - k * .34f) - .13f);
    shaft = min(shaft, max(len2(c.x, c.z) - .64f - .3f * clampf((p.y - 8.5f) / .7f), max(8.5f - p.y, p.y - 9.3f)) * .7f); shaft = min(shaft, max(len2(c.x, c.z) - .76f, fabsf(p.y - .62f) - .09f)); shaft = min(shaft, max(len2(c.x, c.z) - .78f, fabsf(p.y - 4.6f) - .1f)); if (p.y > 9.3f) shaft = max(shaft, p.y - 9.4f); }
  add(h, shaft, PALE);
  // Ribs over the bays, and corner to corner.
  float vaulted = min(nave, cell); if (p.y > 8.9f && ax < 5) { add(h, max(fabsf(ze) - .24f, -(nave + .34f)) * .8f, PALE); add(h, max(fabsf(ax * .667f - fabsf(z)) * .83f - .1f, -(vaulted + .2f)) * .7f, PALE); }
  add(h, max(box(V{ax - 4.45f, p.y - 9.0f, 0}, {.3f, .12f, 999}), -10.f), PALE); { float m = arch(z, p.y - 4.6f, 2.15f, 1.4f); if (p.y > 0) add(h, max(max(fabsf(m - .12f) - .1f, fabsf(ax - 4.1f) - .16f), .9f - p.y) * .8f, PALE); }
  // Mullions in the great window.
  if (p.z > 30) { float g = arch(p.x, p.y - 9.2f, 2.3f, 1.6f), bars = min(fabsf(rep(p.x, 1.15f)) - .06f, fabsf(rep(p.y, 1.5f)) - .035f); add(h, max(max(bars, g), fabsf(p.z - 38.6f) - .08f), DARK); }
  // The steps, the plinth and the crown.
  V c = p - V{0, 0, 15.6f};
  for (int i = 0; i < 3; i++) add(h, box(c - V{0, .09f + i * .18f, 0}, {2.3f - i * .45f, .09f, 2.0f - i * .42f}) - .01f, PALE);
  add(h, min(min(box(c - V{0, .64f, 0}, {.62f, .1f, .62f}), box(c - V{0, 1.15f, 0}, {.46f, .45f, .46f})), box(c - V{0, 1.64f, 0}, {.6f, .07f, .6f})) - .015f, PALE);
  { float drape = 1.72f + .015f * sinf(c.x * 13); float fall = max(fabsf(c.x) - .4f, max(fabsf(c.z) - .66f - .012f * sinf(c.x * 30), max(.95f + .06f * cosf(c.x * 8) - p.y, p.y - drape))); add(h, fall * .8f, RED); V k = c - V{0, 1.84f, 0}; add(h, (len({k.x, k.y * 2.6f, k.z}) - .42f) * .38f, RED); }
  crownAt(h, c - V{0, 1.97f, 0}, .3f);
  // What the king has laid up here: heaps of coin, chests and cups.
  V pw = p; p.z -= 2.2f;
  { float hm = -1; for (auto q : {V{-3.0f, .95f, 11.6f}, V{2.9f, .8f, 12.6f}, V{3.1f, .6f, 9.9f}, V{-2.7f, .55f, 15.6f}, V{2.6f, .9f, 16.2f}, V{-3.4f, .45f, 9.4f}}) hm = max(hm, q.y * (1 - len2(p.x - q.x, (p.z - q.z) * .8f) / (q.y * 1.9f)));
    float d = (p.y - max(hm, -.2f)) * .55f; if (d < .12f) { V q = p * 13; d -= .035f * (noise(q) - .3f) + .02f * noise(q * 2.3f); } if (hm > -.2f || d > .1f) add(h, d + .012f, GOLD); }
  for (auto q : {V{-3.15f, 0, 12.9f}, V{3.2f, 0, 11.3f}}) { V k = p - q; float t = q.x < 0 ? .5f : -.4f; k = {k.x * cosf(t) - k.z * sinf(t), k.y, k.x * sinf(t) + k.z * cosf(t)}; add(h, box(k - V{0, .4f, 0}, {.62f, .4f, .4f}) - .01f, WOOD); for (float b : {-.5f, 0.f, .5f}) add(h, box(k - V{b, .4f, 0}, {.05f, .42f, .425f}), BRONZE); V l = k - V{0, 1.1f, .46f}; add(h, box({l.x, l.y * .9f + l.z * .43f, l.z * .9f - l.y * .43f}, {.62f, .38f, .05f}), WOOD); }
  p = pw;
  // Long banners on the piers.
  if (p.z < 34) { V k = {ax - 3.25f, p.y - 6.3f, ze - .1f}; float w = .07f * sinf(k.x * 8 + p.z) + .03f * sinf(k.x * 19), foot = 4.3f + fabsf(k.x) * .5f + .12f * sinf(k.x * 23 + p.z); add(h, max(box(k - V{0, 0, w}, {.62f, 2.1f, .012f}), foot - p.y) * .6f, RED); add(h, max(fabsf(fabsf(k.x) - .5f) - .035f, max(fabsf(k.z - w) - .022f, max(foot + .1f - p.y, k.y - 2.1f))) * .6f, GOLD); add(h, seg(k, {-.8f, 2.12f, 0}, {1.0f, 2.12f, 0}, .04f), GOLD); }
  figure(h, p, {-1.9f, 0, 21.5f}, 2.9f, BLUE); figure(h, p, {2.1f, 0, 20.5f}, 3.3f, RED);
  return h;
}

// 2. The King's Estate: the castle over the water, late on a summer day.
static float land(float x, float z) {
  float shore = 46 + 5 * sinf(x * .05f + 1) + 3 * sinf(x * .13f), h = -3;
  if (z > shore - 12) h = max(h, -3 + (z - shore + 12) * .27f);
  h = min(h, 5.2f + 1.2f * sinf(x * .06f) + (z > 90 ? (z - 90) * .05f : 0));
  float near = 12 + 2.5f * sinf(x * .3f) + max(0.f, -x) * .9f; float bank = 1.1f + max(0.f, -x - 2) * .28f - max(0.f, z - near + 5) * .42f; h = max(h, bank);
  return h + (fbm({x * .35f, 0, z * .35f}, 3) - .45f) * .8f;
}
static float crenel(V p, float r, float top, float wall) { float a = atan2f(p.z, p.x) * r, q = len2(p.x, p.z); return max(max(fabsf(q - r) - wall, fabsf(p.y - top - .35f) - .45f), -(max(fabsf(rep(a, 1.5f)) - .4f, top - p.y))); }
static void turret(Hit &h, V p, float r, float t, float roof) {
  if (len2(p.x, p.z) > r + 7) { add(h, len2(p.x, p.z) - r - 3, STONE); return; }
  float d = cyl(p - V{0, t * .5f - 4, 0}, r, t * .5f + 4), corb = cyl(p - V{0, t - .2f, 0}, r + .38f, .9f); float a = atan2f(p.z, p.x);
  for (float y = 5; y < t - 2; y += 5.2f) { float s = rep(a + y * .5f, 1.57f) * r; d = max(d, -max(max(fabsf(s) - .24f, fabsf(p.y - y) - .8f), r - .6f - len2(p.x, p.z))); }
  add(h, min(d, corb), STONE); for (float y : {t * .4f, t * .72f}) add(h, cyl(p - V{0, y, 0}, r + .1f, .13f), PALE);
  if (roof > 0) { add(h, spire(p - V{0, t + .7f, 0}, r + .75f, roof, 0), ROOF); add(h, seg(p, {0, t + roof, 0}, {0, t + roof + 2.2f, 0}, .07f), IRON); } else add(h, crenel(p, r + .2f, t + .6f, .2f), STONE);
}
static float tree(V p, float s, float seed, int o) {
  V q = p - V{0, s * .72f, 0}; float far = len({q.x, q.y * .85f, q.z}) - s * .62f; if (far > s * .35f) return far - s * .1f;
  float d = 1e9; for (int i = 0; i < 11; i++) { float a = i * 2.4f + seed, y = s * (.42f + .062f * i), r = s * (.34f - .021f * i); d = smin(d, len(p - V{cosf(a) * r, y + sinf(seed * 3 + i * 5) * s * .05f, sinf(a) * r}) - s * (.2f - .007f * i), s * .06f); }
  float f = 9 / s; return (d + (fbm(p * f + V{seed, 0, seed}, o) - .5f) * s * .34f) * .55f;
}
static Hit estate(V p) {
  float g = land(p.x, p.z); Hit h = {(p.y - g) * .62f, GRASS}; add(h, p.y + .35f, WATER);
  if (p.z > 40 && p.y < 60) {
    V c = p - V{7, 4.6f, 74}; float b = box(c - V{0, 13, 4}, {31, 26, 26}); if (b > 6) add(h, b, STONE); else {
      // The curtain wall and its towers.
      auto wall = [&](V a, V bb, float t) { V m = (a + bb) * .5f; float L = len(bb - a) * .5f; V u = norm(bb - a); V k = c - m; float al = dot(k, u), ac = k.x * u.z - k.z * u.x; float d = box({al, c.y - t * .5f + 4, ac}, {L, t * .5f + 4, 1.1f}); float mer = max(box({al, c.y - t - .5f, ac + .9f}, {L, .6f, .25f}), -(max(fabsf(rep(al, 2.2f)) - .55f, t - c.y + .15f))); float corb = box({al, c.y - t + .25f, ac}, {L, .22f, 1.35f}); return min(min(d, mer), corb); };
      V A = {-25, 0, -12}, B = {-6, 0, -17}, C = {8, 0, -17}, D = {25, 0, -10};
      float w = min(min(wall(A, B, 7.5f), wall(C, D, 7.5f)), wall(B, C, 8.5f)); w = max(w, -max(arch(c.x - 1, c.y - 2.8f, 1.7f), fabsf(c.z + 17) - 3)); add(h, w, STONE);
      turret(h, c - A, 2.9f, 12, 6.5f); turret(h, c - V{-4.4f, 0, -17.4f}, 2.4f, 13.5f, 7.5f); turret(h, c - V{6.4f, 0, -17.4f}, 2.4f, 13.5f, 7.5f); turret(h, c - D, 3, 12.5f, 0);
      // The great house within: steep roofs, dormers, tall windows.
      V k = c - V{-9, 0, 3}; float body = box(k - V{0, 7, 0}, {11, 9, 5.5f}); for (float y : {6.f, 11.f}) body = max(body, -max(max(fabsf(rep(k.x + 1.2f, 2.9f)) - .55f, arch(rep(k.x + 1.2f, 2.9f), k.y - y - 1, .55f)), max(y - 1.2f - k.y, max(-5.0f - k.z + 0.f, -99.f) > 0 ? -1.f : k.z + 5.0f))); add(h, body, PALE);
      { float ry = k.y - 16, s = (fabsf(k.z) * .86f + ry * .5f - 5.1f * .86f); add(h, max(s, max(fabsf(k.x) - 11.3f, -ry)), ROOF); float dz = k.z + 4.4f, dx = rep(k.x, 5.4f); if (fabsf(k.x) < 9) { add(h, box({dx, k.y - 17.3f, dz}, {.75f, 1.3f, 1.1f}), PALE); add(h, spire({dx, k.y - 18.5f, dz}, 1.1f, 2.4f, 4), ROOF); add(h, box({dx, k.y - 17.2f, dz + 1.08f}, {.4f, .8f, .06f}), DARK); } for (float x : {-7.5f, 3.f}) add(h, box(k - V{x, 23.5f, .5f}, {.7f, 2.6f, .9f}), STONE); }
      // The keep and its stair tower.
      V q = c - V{9, 0, 2}; float K = box(q - V{0, 11, 0}, {6, 15, 6}); for (float y : {8.f, 14.f, 20.f}) for (float x : {-2.6f, 2.6f}) { K = max(K, -max(max(arch(q.x - x, q.y - y - .6f, .5f), y - 1 - q.y), q.z + 5.4f)); K = max(K, -max(max(arch(q.z - x, q.y - y - .6f, .5f), y - 1 - q.y), 5.4f - fabsf(q.x))); } add(h, K, STONE);
      add(h, box(q - V{0, 26, 0}, {6.5f, .5f, 6.5f}), PALE); { float e = max(max(fabsf(q.x), fabsf(q.z)) - 6.5f, 6.1f - max(fabsf(q.x), fabsf(q.z))); float al = fabsf(q.x) > fabsf(q.z) ? q.z : q.x; add(h, max(max(e, fabsf(q.y - 27.1f) - .75f), -(max(fabsf(rep(al, 2.1f)) - .5f, 26.9f - q.y))), STONE); }
      for (float x : {-6.f, 6.f}) for (float z : {-6.f, 6.f}) turret(h, q - V{x, 0, z}, 1.5f, 28.5f, 6.5f);
      add(h, spire(q - V{0, 26.4f, 0}, 4.6f, 13, 8), ROOF); add(h, seg(q, {0, 38, 0}, {0, 43, 0}, .08f), IRON); { V f = q - V{1.7f, 41.7f, .12f * sinf(q.x * 2.4f)}; add(h, box(f, {1.7f, .75f - f.x * .12f, .03f}) * .7f, RED); }
      // The chapel, with its needle.
      V e = c - V{-19.5f, 0, -3}; add(h, box(e - V{0, 4, 0}, {2.6f, 6, 6}), PALE); add(h, max(fabsf(e.x) * .85f + (e.y - 10) * .53f - 2.5f, max(fabsf(e.z) - 6.2f, 10 - e.y)), ROOF); add(h, spire(e - V{0, 11, -4}, 1.3f, 12, 8), ROOF); }
  }
  // Trees along the far shore, a grove, and the great oak that frames the view.
  if (p.z > 30 && p.y < 22) { float cx = roundf(p.x / 5.5f); for (int i = -1; i <= 1; i++) { float n = cx + i, r = hashi((int)n, 3, 1), x = n * 5.5f + r * 3, z = 49 + 5 * sinf(x * .05f + 1) + 3 * sinf(x * .13f) + r * 6; if (fabsf(x - 8) < 7 || r < .22f) continue; add(h, tree(p - V{x, land(x, z) - .6f, z}, 6.5f + r * 5, n, 4), LEAF); } }
  if (p.z < 26) { V t = p - V{-7.2f, 2.0f, 13.2f}; float bend = .5f * sinf(t.y * .33f), tr = (len2(t.x - bend, t.z) - .62f + .028f * t.y - .5f * exp(-max(t.y, 0.f) * 1.3f) + .06f * sinf(atan2f(t.z, t.x - bend) * 7 + t.y)) * .7f; add(h, max(tr, t.y - 13), WOOD); add(h, seg(t, {.5f, 6.2f, 0}, {4.4f, 9.6f, .6f}, .2f), WOOD); add(h, seg(t, {.3f, 7.5f, 0}, {-3.6f, 11, .5f}, .22f), WOOD); add(h, seg(t, {.4f, 5.2f, 0}, {2.6f, 6.6f, -1}, .12f), WOOD);
    float o = 1e9; for (auto q : {V{4.8f, 10.1f, .6f}, V{2.2f, 12.2f, -.4f}, V{-1.2f, 13.4f, .8f}, V{-4.2f, 11.6f, .2f}, V{1, 14.8f, .6f}, V{3.4f, 14, 1.4f}, V{3.1f, 6.9f, -1.2f}}) o = min(o, len((t - q) * V{.8f, 1.25f, .8f}) - (q.y < 7 ? .75f : 1.75f)); if (o < 1.4f) { o += (fbm(t * 1.5f, 5) - .47f) * 2.5f; o *= .4f; } else o -= .9f; add(h, o, LEAF);
    // Reeds.
    float n = land(p.x, p.z); { float up = p.y - n; if (p.z > 5 && p.z < 18 && up < 3) {
      // Reeds. A step never goes past the nearest ones, or they come out in pieces.
      if (up > 1.75f) h.d = min(h.d, max(up - 1.7f, .03f) * .6f); else { float b = 9; int cx = (int)roundf(p.x / .16f), cz = (int)roundf(p.z / .22f);
        for (int v = -1; v <= 1; v++) for (int w = -2; w <= 2; w++) { int ix = cx + w, iz = cz + v; float r = hashi(ix, iz, 5); if (r < .62f || iz < 28 || iz > 76) continue; float tall = .55f + (r - .62f) * 2.7f, u = clampf(up / tall), a = hashi(ix, iz, 6) - .5f, g = hashi(ix, iz, 7) - .5f;
          float dx = p.x - ix * .16f - a * .1f - (.05f + a * .28f) * u * u, dz = p.z - iz * .22f - g * .12f - g * .2f * u * u; b = min(b, max(len2(dx, dz * .8f) - .0095f * (1.04f - u * u * u), up - tall)); }
        add(h, b * .6f, LEAF); h.d = min(h.d, max(.05f, b * .6f)); } } }
    figure(h, p, {3.1f, land(3.1f, 8.6f) - .05f, 8.6f}, 2.9f, RED); figure(h, p, {4.35f, land(4.35f, 9.1f) - .05f, 9.1f}, 3.4f, BLUE); }
  // A boat on the water.
  { V b = p - V{-1.5f, -.3f, 30}; float hull = (len({b.x * .36f, b.y * 1.5f, b.z * 1.1f}) - .62f) * .6f; hull = max(max(hull, b.y - .28f + .07f * cosf(b.x * 1.3f)), -(len({b.x * .38f, (b.y - .2f) * 1.5f, b.z * 1.2f}) - .5f) * .6f); add(h, hull, WOOD); add(h, len((b - V{-.4f, .55f, 0}) * V{1.4f, .75f, 1.4f}) - .42f, RED); add(h, len(b - V{-.4f, 1.15f, 0}) - .15f, RED); add(h, seg(b, {-.1f, .7f, 0}, {1.4f, -.4f, -1.1f}, .025f), WOOD); }
  return h;
}

// 3. The Bell Tower: alone above the fog, at first light.
// Broken rock: slabs of it, each tipped its own way.
static float shard(float x, float z) {
  float best = -9; float sx = x * .9f + z * .5f, sz = z * .9f - x * .4f; for (int l = 0; l < 2; l++) { float f = l ? 2.6f : 1.05f, b = -9; int cx = (int)floorf(sx * f), cz = (int)floorf(sz * f);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { V c = {(float)(cx + i), 7.f + l * 5, (float)(cz + j)}; float u = noise(c * 7.3f), v = noise(c * 5.1f + V{3, 1, 9}), w = noise(c * 6.7f + V{8, 2, 4}); float dx = sx * f - cx - i - .5f - (u - .5f), dz = sz * f - cz - j - .5f - (v - .5f); b = max(b, w * .8f + dx * (u - .5f) * 1.6f + dz * (v - .4f) * 1.6f - max(fabsf(dx), fabsf(dz)) * 1.5f); }
    best = l ? best + b * .3f : b * .95f; }
  return best * .8f;
}
static float crag(float x, float z) { float r = len2(x + 2.0f, (z - 8.6f) * .9f); return -.2f - max(0.f, r - 2.2f) * .85f - ss(3, 7, r) * 6 + (fbm({x * .8f, 1, z * .8f}, 3) - .5f) * 1.5f + shard(x, z); }
static Hit tower(V p) {
  Hit h = {1e9, ROCK}; if (p.z < 26) { float r0 = len2(p.x + 2.0f, (p.z - 8.6f) * .9f), least = p.y + .2f + max(0.f, r0 - 2.2f) * .85f + ss(3, 7, r0) * 6 - 1.9f; add(h, least > .6f ? least * .45f : (p.y - crag(p.x, p.z)) * .36f, ROCK); figure(h, p, {-2.0f, crag(-2.0f, 9.2f) - .04f, 9.2f}, 2.85f, RED); } else add(h, max(26 - p.z + 30, 1.f) , ROCK);
  V c = p - V{5, -26, 74}; float b = box(c - V{0, 36, 0}, {13, 44, 13}); if (b > 5) { h.d = min(h.d, max(b, 1.f)); if (h.d == b) h.m = STONE; } else {
    float ax = fabsf(c.x), az = fabsf(c.z), mx = max(ax, az), mn = min(ax, az), al = ax > az ? c.z : c.x; V o = {mn, c.y, mx};
    float d = box(c - V{0, 26, 0}, {7, 28, 7});
    // Lancets, two by two; tall openings where the bells hang.
    float lx = fabsf(al) - 2.1f; for (float y : {10.f, 21.f, 31.f}) d = max(d, -max(max(arch(lx, c.y - y - 2.6f, .85f, 1.8f), y - 2.6f - c.y), 6.1f - mx));
    float bell = max(max(arch(lx, c.y - 48, 1.35f, 1.8f), 40.5f - c.y), 0.f - 99); d = max(d, -bell); d = max(d, -box(c - V{0, 46, 0}, {5.6f, 6, 5.6f}));
    add(h, d, STONE); if (c.y > 39 && c.y < 53) { add(h, max(bell - .0f, max(fabsf(mx - 6.4f) - .1f, fabsf(rep(c.y, .75f)) - .1f)), DARK); add(h, max(fabsf(lx) - .1f, max(fabsf(mx - 6.6f) - .16f, fabsf(c.y - 45.5f) - 5)), PALE); V k = c - V{0, 45.2f, 0}; float r = len2(k.x, k.z); add(h, max(fabsf(r - 1.5f + .5f * ss(-1.8f, 1.8f, k.y) - .35f * ss(-1.0f, -1.9f, k.y)) - .1f, fabsf(k.y) - 1.9f) * .7f, BRONZE); }
    for (float y : {10.f, 21.f, 31.f}) { float g = max(max(arch(lx, c.y - y - 2.6f, .85f, 1.8f), y - 2.6f - c.y), 0.f - 99); add(h, max(g, fabsf(mx - 6.35f) - .05f), GLASS); add(h, max(max(fabsf(g) - .13f, mx - 7.22f), 6.8f - mx), PALE); add(h, max(max(fabsf(lx) - .07f, g), fabsf(mx - 6.55f) - .1f), PALE); }
    { float g = max(bell, -99.f); add(h, max(max(fabsf(g) - .17f, mx - 7.28f), 6.8f - mx), PALE); }
    // String courses, blind arcades, and buttresses that step in as they climb.
    for (float y : {3.5f, 15.6f, 26.4f, 37.2f, 53.8f}) add(h, box(c - V{0, y, 0}, {7.35f, .28f, 7.35f}), PALE);
    { float s = rep(al, 1.17f), a = max(arch(s, c.y - 38.9f, .42f, 1.7f), 37.4f - c.y); add(h, max(max(fabsf(a) - .08f, mx - 7.14f), max(6.8f - mx, fabsf(al) - 5.6f)), PALE); }
    for (int i = 0; i < 4; i++) { float y0 = i * 13.2f, y1 = y0 + 13.2f, out = 9.4f - i * .62f; V q = o - V{6.1f, (y0 + y1) * .5f, 0}; float k = max(fabsf(q.x) - .8f, max(fabsf(q.y) - 6.6f, max(q.z - out + max(0.f, c.y - y1 + 1.5f) * .8f, 5 - q.z))); add(h, k * .8f, i % 2 ? STONE : STONE); add(h, max(fabsf(q.x) - .92f, max(fabsf(c.y - y1 + 1.7f) - .12f, max(q.z - out - .12f, 5 - q.z))), PALE); }
    // The parapet, four pinnacles, and the spire with its crockets.
    { float e = max(mx - 7.45f, 7.05f - mx); add(h, max(max(e, fabsf(c.y - 55) - 1.1f), -max(arch(rep(al, 1.24f), c.y - 55.1f, .36f, 1.6f), 54.4f - c.y)), PALE); }
    { V q = {ax - 6.7f, c.y - 54, az - 6.7f}; add(h, box(q - V{0, 2, 0}, {.85f, 2.3f, .85f}), PALE); add(h, spire(q - V{0, 4.3f, 0}, 1.02f, 6.2f, 4), PALE); float t = q.y - 4.6f; if (t > 0 && t < 6) { float w = 1.02f * (1 - t / 6.2f); V s = {fabsf(q.x) - w, rep(t, .9f), fabsf(q.z) - w}; add(h, len(s) - .15f, PALE); } add(h, len(q - V{0, 10.6f, 0}) - .22f, GOLD); }
    { V q = c - V{0, 54, 0}; add(h, spire(q, 5.6f, 27, 8), ROOF); if (q.y > 0 && q.y < 26) { float w = 5.6f * (1 - q.y / 27), a = atan2f(q.z, q.x), t = rep(a - .3927f, .7854f), r = len2(q.x, q.z), w8 = w * 1.0824f; add(h, len({r * cosf(t) - w8, 0, r * sinf(t)}) * .8f - .11f, PALE); add(h, len({r * cosf(t) - w8 - .1f, rep(q.y, 1.5f), r * sinf(t)}) - .2f, PALE); }
      for (int s = 0; s < 1; s++) { V k = {mn, q.y - 3.4f, mx - 4.9f}; add(h, box(k, {.8f, 2, .9f}), PALE); add(h, spire(k - V{0, 2, 0}, 1.2f, 3.4f, 4), ROOF); add(h, box(k - V{0, 0, .9f}, {.42f, 1.4f, .06f}), DARK); }
      add(h, seg(q, {0, 26.4f, 0}, {0, 31, 0}, .13f), GOLD); add(h, seg(q, {-.9f, 29.4f, 0}, {.9f, 29.4f, 0}, .12f), GOLD); add(h, len(q - V{0, 27.4f, 0}) - .42f, GOLD); }
    // The scaffolding on its west side.
    { V q = c - V{-9.3f, 0, 0}; if (q.y > 0 && q.y < 38) { float px = min(fabsf(q.x - 1.6f), fabsf(q.x + 1.6f)); float pole = len2(px, rep(q.z, 3.4f)) - .11f; add(h, max(pole, fabsf(q.z) - 5.4f), WOOD); add(h, box({q.x, rep(q.y - 2, 4.4f), q.z}, {1.8f, .09f, 5.4f}), WOOD); float yy = rep(q.y - 4.2f, 4.4f); add(h, max(fabsf(fabsf(yy) - fabsf(rep(q.z, 6.8f)) * .64f) * .8f - .07f, max(fabsf(q.x + 1.6f) - .07f, fabsf(q.z) - 5.4f)), WOOD); } }
    // The church at its foot, mostly drowned.
    { V q = c - V{15, 0, 3}; add(h, box(q - V{0, 6, 0}, {9, 12, 6}), STONE); add(h, max(fabsf(q.z) * .87f + (q.y - 18) * .5f - 5.5f, max(fabsf(q.x) - 9.2f, 18 - q.y)), ROOF); }
  }
  // Lesser spires, far down in the fog.
  for (auto s : {V{-38, -30, 150}, V{-29, -33, 171}, V{44, -28, 190}, V{-60, -25, 210}}) { V q = p - s; if (len2(q.x, q.z) > 12) { h.d = min(h.d, max(1.f, len2(q.x, q.z) - 7)); continue; } add(h, box(q - V{0, 8, 0}, {2.6f, 12, 2.6f}), STONE); add(h, spire(q - V{0, 20, 0}, 3, 14, 8), ROOF); }
  return h;
}
// A king asleep on a tomb.
static void bier(Hit &h, V p) {
  // The tomb: a plinth, a row of blind arches, a heavy lid.
  { V c = p - V{0, .55f, 5.2f}; float b = box(c, {1.36f, .45f, .42f}); b = max(b, -max(max(arch(rep(c.x, .34f), c.y - .08f, .12f, 1.5f), -.32f - c.y), c.z + .36f)); add(h, b, PALE); add(h, min(box(c - V{0, .47f, 0}, {1.46f, .05f, .5f}), box(c - V{0, -.42f, 0}, {1.44f, .06f, .49f})) - .015f, PALE); }
  V k = p - V{0, 1.09f, 5.2f};
  if (k.y > -.8f && k.y < .8f && fabsf(k.x) < 1.7f) {
    // A pillow, and the head on it, face to the sky.
    { V q = k - V{-1.0f, .08f, 0}; add(h, (len({q.x * 1.0f, q.y * 2.5f, q.z * .85f}) - .25f) * .4f, PALE); }
    V f = k - V{-.92f, .25f, 0}; float head = len({f.x * .82f, f.y, f.z * 1.12f}) - .105f; head = smin(head, len((f - V{.075f, .035f, 0}) * V{1, 1, 1.1f}) - .072f, .05f);
    head = smin(head, seg(f, {-.012f, .105f, 0}, {.05f, .142f, 0}, .013f), .025f); head = smin(head, seg(f, {-.03f, .1f, -.05f}, {-.03f, .1f, .05f}, .014f), .02f); head = smin(head, seg(f, {.085f, .105f, -.02f}, {.085f, .105f, .02f}, .012f), .02f);
    head = max(head, -(len(f - V{.0f, .108f, -.055f}) - .018f)); add(h, head * .8f, FLESH);
    // A long grey beard over the collar, and hair on the pillow.
    { float b = smin(seg(f, {.11f, .05f, 0}, {.33f, .03f, 0}, .06f), seg(f, {.3f, .03f, 0}, {.44f, .0f, 0}, .03f), .06f) + .008f * sinf(f.z * 120 + f.x * 20) + .006f * sinf(f.z * 60 + f.x * 45); add(h, b * .6f, HAIR); float a = len({(f.x + .05f) * .8f, (f.y + .05f) * 1.2f, f.z * .85f}) - .128f + .006f * sinf(f.y * 90 + f.x * 30); add(h, max(a, f.y - .015f) * .6f, HAIR); }
    { V c = f - V{-.075f, .02f, 0}; crownAt(h, {c.y, -c.x, c.z}, .108f); }
    // The body under a heavy mantle that spills over the edge.
    float w = clampf((k.x + .62f) / 1.6f), r = .215f - .06f * w + .035f * exp(-(w - .22f) * (w - .22f) * 40) + .07f * exp(-(w - .97f) * (w - .97f) * 160); V q = {max(fabsf(k.x - .22f) - .84f, 0.f), k.y - .02f, k.z * .72f};
    float fold = .012f * sinf(k.x * 21 + k.z * 16 + 2 * sinf(k.x * 5)) + .008f * sinf(k.x * 43 - k.z * 22); add(h, max((len(q) - r - fold) * .6f, -k.y - .02f), RED);
    // Arms crossed on a sword.
    float arm = smin(seg(k, {-.55f, .2f, -.19f}, {-.2f, .25f, -.17f}, .058f), seg(k, {-.2f, .25f, -.17f}, {-.17f, .285f, -.02f}, .045f), .04f); add(h, (arm + .005f * sinf(k.x * 70)) * .8f, RED); add(h, seg(k, {-.17f, .29f, -.035f}, {-.15f, .3f, .04f}, .036f), FLESH);
    add(h, box(k - V{.36f, .262f, 0}, {.52f, .008f, .026f}) - .003f, IRON); add(h, seg(k, {-.16f, .28f, -.15f}, {-.16f, .28f, .15f}, .016f), GOLD); add(h, seg(k, {-.16f, .28f, 0}, {-.34f, .3f, 0}, .015f), GOLD); add(h, len(k - V{-.36f, .3f, 0}) - .03f, GOLD);
  }
  { float x = p.x - .28f, fall = .3f + .1f * sinf(x * 3.1f) + .05f * sinf(x * 9), z = p.z - 4.645f - .028f * sinf(x * 19 + sinf(p.y * 3)) - .014f * sinf(x * 41); add(h, max(max(fabsf(z) - .03f, fabsf(x) - .8f - .05f * sinf(p.y * 7)), max(p.y - 1.13f, fall - p.y)) * .55f, RED); float t = p.y - fall; add(h, max(max(fabsf(z + .006f) - .034f, fabsf(x) - .8f), fabsf(t - .05f) - .022f) * .55f, GOLD); }
}
// 4. The wall painting in the chapel: the king asleep on his own tomb, and three who watch him.
static Hit mural(V p) {
  Hit h = {p.y, FLOOR};
  // Gilded niches in a wall.
  { float x = rep(p.x, 1.24f); if (fabsf(p.x) > 1.86f) x = fabsf(p.x) - 1.24f; float n = arch(x, p.y - 2.05f, .5f, 1.5f), w = 6.75f - p.z; add(h, max(w, -max(n, p.z - 7.5f)) * .8f, STONE); add(h, max(7.35f - p.z, n - .02f), OCHRE);
    add(h, max(max(fabsf(n - .05f) - .045f, fabsf(p.z - 6.72f) - .07f), .3f - p.y) * .8f, PALE); add(h, seg({fabsf(fabsf(p.x) - .62f), p.y, p.z}, {0, .3f, 6.66f}, {0, 2.05f, 6.66f}, .05f), PALE); add(h, box({fabsf(fabsf(p.x) - .62f), p.y - 2.05f, p.z - 6.66f}, {.09f, .05f, .09f}) - .01f, GOLD); }
  add(h, box(p - V{0, .14f, 6.2f}, {2.6f, .14f, .62f}), PALE); add(h, box(p - V{0, .05f, 5.2f}, {1.75f, .05f, .85f}), PALE);
  bier(h, p);
  figure(h, p, {-1.24f, .27f, 6.5f}, -.38f, BLUE); figure(h, p, {0, .27f, 6.55f}, .06f, GREEN); figure(h, p, {1.24f, .27f, 6.5f}, .42f, BLUE);
  // Two tall candles.
  for (float x : {-1.3f, 1.3f}) { V c = p - V{x, 0, 4.3f}; add(h, min(cyl(c - V{0, .5f, 0}, .028f, .5f), min(cyl(c - V{0, .05f, 0}, .15f, .05f), min(len(c - V{0, .55f, 0}) - .055f, cyl(c - V{0, 1.0f, 0}, .1f, .015f)))), GOLD); add(h, cyl(c - V{0, 1.2f, 0}, .034f, .2f), PALE); add(h, (len((c - V{0, 1.47f, 0}) * V{1, .42f, 1}) - .024f) * .45f, FIRE); }
  return h;
}
// 5. The Kings Below: the burial of the First King, on a bright morning.
static Hit burial(V p) {
  Hit h = {p.y, FLOOR}; float in = arch(p.x, p.y - 5.4f, 3.7f, 1.5f), z = rep(p.z - 6.6f, 3.4f), zr = rep(p.z - 4.9f, 3.4f);
  float shell = max(-in, in - .9f), win = max(arch(z, p.y - 7.0f, .52f, 1.9f), 5.0f - p.y); shell = max(shell, -max(win, 1.6f - fabsf(p.x)));
  float ends = max(p.z - 21, -5 - p.z), great = max(arch(p.x, p.y - 6.2f, 1.5f, 1.7f), 3.4f - p.y);
  add(h, max(shell, p.z - 22) * .8f, STONE); add(h, max(max(-ends, in - .9f), max(ends - .8f, -max(great, 19 - p.z))) * .8f, STONE);
  { float bars = min(fabsf(rep(p.x, .75f)) - .045f, fabsf(rep(p.y, 1.1f)) - .025f); add(h, max(max(bars, great), fabsf(p.z - 21.4f) - .07f), DARK); }
  // Shafts on the walls, and a rib from each.
  { float ax = fabsf(p.x), out = max(in - .3f, ends), s = min(len2(ax - 3.62f, zr) - .2f, min(len2(ax - 3.5f, zr - .24f), len2(ax - 3.5f, zr + .24f)) - .09f); add(h, max(s, max(p.y - 5.4f, out)), PALE); add(h, max(max(max(fabsf(zr) - .16f, -(in + .26f)), 5.3f - p.y), out) * .8f, PALE); add(h, max(max(max(fabsf(p.y - 5.35f) - .13f, -(in + .34f)), fabsf(zr) - .42f), out), PALE); add(h, max(max(max(fabsf(p.y - .3f) - .3f, -(in + .3f)), fabsf(zr) - .4f), out), PALE); }
  for (int i = 0; i < 2; i++) add(h, box(p - V{0, .07f + i * .14f, 5.2f}, {2.3f - i * .4f, .07f, 1.5f - i * .4f}) - .01f, PALE);
  V q = p - V{0, .28f, 0}; { float o = box(q - V{0, .85f, 5.1f}, {1.55f, .85f, .75f}); if (o > .3f) add(h, o + .02f, PALE); else bier(h, q); }
  // Lilies, laid all along the foot of it and in armfuls on the steps.
  if (p.y < 1.1f && fabsf(p.x) < 2.3f && p.z > 3.2f && p.z < 4.6f) { float b = 9; int cx = (int)roundf(p.x / .15f), cz = (int)roundf(p.z / .15f);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int ix = cx + i, iz = cz + j; float r = hashi(ix, iz, 11), X = ix * .15f, Z = iz * .15f, heap = .5f - fabsf(Z - 4.05f) * .75f - .12f * fabsf(sinf(X * 2.3f)) - .05f * X * X; if (heap < .12f || r < .16f) continue;
      V c = p - V{X + (r - .5f) * .07f, .06f + heap * (.6f + .5f * hashi(ix, iz, 12)), Z}; float t = hashi(ix, iz, 13) * 6.28f, u = .55f, cx2 = c.x * cosf(t) - c.z * sinf(t), cz2 = c.x * sinf(t) + c.z * cosf(t); V k = {cx2, c.y * u - cz2 * .83f, c.y * .83f + cz2 * u}; float a = atan2f(k.z, k.x), l = len2(k.x, k.z), y = k.y;
      float R = .012f + .065f * powf(clampf((y + .04f) / .12f), 1.6f) * (.72f + .28f * cosf(a * 6)); b = min(b, max(fabsf(l - R) - .004f, fabsf(y - .02f) - .06f) * .5f); add(h, seg(k, {0, -.03f, 0}, {0, .06f, 0}, .006f), OCHRE); add(h, seg(c, {0, -.02f, .01f}, {.03f, -.3f, .05f}, .009f), LEAF); }
    add(h, b, LILY); if (h.d > .05f) h.d = .05f; }
  else if (p.y < 1.4f) { float o = box(p - V{0, .5f, 3.9f}, {2.3f, .6f, .72f}); if (o > .01f) h.d = min(h.d, max(o + .01f, .02f)); }
  // Tall candles, and those who came: two lines of them, going back.
  for (float x : {-2.05f, 2.05f}) for (float zz : {4.3f, 6.2f}) { V c = p - V{x, 0, zz}; add(h, min(cyl(c - V{0, .75f, 0}, .03f, .75f), min(cyl(c - V{0, .05f, 0}, .19f, .05f), min(len(c - V{0, .8f, 0}) - .06f, cyl(c - V{0, 1.5f, 0}, .12f, .017f)))), GOLD); add(h, cyl(c - V{0, 1.8f, 0}, .042f, .3f), PALE); add(h, (len((c - V{0, 2.17f, 0}) * V{1, .42f, 1}) - .027f) * .45f, FIRE); }
  for (int i = 0; i < 4; i++) { float zz = 7.6f + i * 2.3f, x = 2.2f + .1f * (i % 2); figure(h, p, {-x, 0, zz}, 2.6f - 3.14f * .5f, i % 2 ? BLUE : RED); figure(h, p, {x, 0, zz + .4f}, -2.6f + 3.14f * .5f, i % 2 ? RED : BLUE); }
  return h;
}
static Hit map(V p) { if (scene == 4) return burial(p); return scene == 0 ? vault(p) : scene == 1 ? estate(p) : scene == 2 ? tower(p) : mural(p); }

// The sky: cloud as seen from below, lit on the side the sun is on.
static V sky(V d, bool seen) {
  float up = max(d.y, 0.f), s = max(dot(d, SUN), 0.f);
  if (scene == 3) return V{.1f, .11f, .13f};
  if (scene == 0 || scene == 4) return mix(V{.95f, .93f, .82f}, V{.42f, .6f, .9f}, ss(0, .6f, up)) * 1.25f;
  auto cloud = [&](V q, float cover) { V w = {fbm(q * .7f, 3), 0, fbm(q * .7f + V{5, 0, 2}, 3)}; return clampf((fbm(q + w * 1.3f, seen ? 7 : 3) - cover) * 4.2f); };
  if (scene == 1) {
    V c = mix(V{.9f, .62f, .34f}, V{.055f, .15f, .3f}, powf(ss(-.02f, .62f, up), .62f)); c = c + V{1, .62f, .3f} * powf(s, 5) * .5f;
    // Great heaped clouds standing over the horizon.
    float az = atan2f(d.x, d.z); V q = {az * 3.4f + 1.3f, up * 6.2f, .5f}; auto heap = [&](V k) { return clampf((fbm(k + V{fbm(k * 1.5f, 3) * .9f, 0, 0}, seen ? 8 : 3) - .47f + .16f * exp(-(k.y - 2.5f) * (k.y - 2.5f) * .28f) - .2f * ss(4.2f, 6, k.y)) * 5.5f); };
    float a = heap(q); if (a > 0) { float l = clampf(.62f + (a - heap(q + V{-.24f, .2f, 0})) * 1.5f - (heap(q + V{-.5f, .45f, 0})) * .35f); V k = mix(V{.17f, .18f, .25f}, V{1.25f, .9f, .58f}, l * l * (3 - 2 * l)); c = mix(c, mix(k, V{1, .74f, .5f}, exp(-up * 9)), a * .95f); }
    float hi = cloud({d.x / (up + .2f) * 1.5f, 0, d.z / (up + .2f) * .5f}, .6f) * ss(.25f, .55f, up); return mix(c, V{.95f, .75f, .58f}, hi * .35f);
  }
  V c = mix(V{.98f, .5f, .28f}, V{.46f, .22f, .3f}, ss(0, .17f, up)); c = mix(c, V{.1f, .1f, .22f}, ss(.1f, .45f, up)); c = mix(c, V{.03f, .045f, .12f}, ss(.35f, .9f, up));
  c = c + V{1.4f, .75f, .35f} * powf(s, 22) * .9f + V{.9f, .4f, .25f} * powf(s, 4) * .32f; if (seen) c = c + V{3, 2.4f, 1.6f} * ss(.99925f, .9996f, s);
  float k = 1 / (up + .16f); V q = {d.x * k * 1.15f + 2, 0, d.z * k * .42f}; float a = cloud(q, .45f) * ss(.03f, .14f, up), lit = clampf(.45f + (a - cloud(q + V{SUN.x * .22f, 0, .16f}, .45f)) * .9f) * exp(-up * 1.5f);
  return mix(c, mix(V{.07f, .065f, .14f}, V{1.15f, .46f, .27f}, lit), a * .85f);
}
static float march(V o, V d, float tmax, Hit &h, bool primary) { float t = primary ? .02f : .03f; int n = primary ? 420 : 110; for (int i = 0; i < n && t < tmax; i++) { h = map(o + d * t); if (h.d < (primary ? .0006f * t + .0006f : .004f + .001f * t)) return t; t += max(h.d, .0025f + t * .0002f); } h.m = 0; return tmax; }
static V normal(V p, float e) { V n = {0, 0, 0}; for (int i = 0; i < 4; i++) { V k = {(i & 1) ? 1.f : -1.f, (i & 2) ? 1.f : -1.f, 0}; k.z = k.x * k.y; n = n + k * map(p + k * e).d; } return norm(n); }
static float shade(V p, V n, V l, float far) { Hit h; float t = march(p + n * .03f, l, far, h, false); return h.m ? 0.f : 1.f; }
// Courses of cut stone: each block its own tone, with a dark joint.
static V ashlar(V p, V n, V base, float w, float hh) { float u = fabsf(n.x) > fabsf(n.z) ? p.z : p.x; if (fabsf(n.y) > .7f) return base * (.85f + .3f * fbm(p * 1.3f, 4)); int j = (int)floorf(p.y / hh); u += (j & 1) * w * .5f + hashi(j, 1, 9) * w * .3f; int i = (int)floorf(u / w); float fu = fabsf(u / w - i - .5f) * w, fv = fabsf(p.y / hh - j - .5f) * hh, joint = min(w * .5f - fu, hh * .5f - fv); return base * ((.82f + .28f * hashi(i, j, 3)) * (.78f + .42f * fbm(p * 1.1f, 5)) * mixf(.62f, 1, ss(.004f, .03f + w * .012f, joint))); }
static V albedo(int m, V p, V n) {
  if (scene == 3) switch (m) { // Few colours, and earthy: what a wall painter had.
    case OCHRE: { float d = fabsf(rep(p.x + p.y, .2f)), e = fabsf(rep(p.x - p.y, .2f)); return V{.6f, .38f, .12f} * (min(d, e) < .012f ? .6f : 1.f) * (.8f + .4f * fbm(p * 3, 4)); }
    case STONE: return ashlar(p, n, {.2f, .085f, .065f}, .6f, .3f); case PALE: return V{.58f, .49f, .36f} * (.8f + .35f * fbm(p * 5, 4)); case FLOOR: { int k = ((int)floorf(p.x * 2.2f) + (int)floorf(p.z * 2.2f)) & 1; return k ? V{.36f, .28f, .19f} : V{.1f, .055f, .05f}; }
    case RED: return V{.36f, .035f, .025f} * (.75f + .5f * noise(p * 9)); case BLUE: return V{.045f, .075f, .13f} * (.7f + .6f * noise(p * 6)); case GREEN: return V{.05f, .075f, .05f} * (.7f + .6f * noise(p * 6));
    case FLESH: return {.55f, .37f, .26f}; case HAIR: return {.42f, .4f, .36f}; case FIRE: return {1, .8f, .4f}; }
  switch (m) {
    case LILY: return {.86f, .84f, .74f}; case OCHRE: return {.75f, .42f, .06f}; case FLESH: return {.5f, .4f, .32f}; case HAIR: return {.5f, .48f, .44f}; case FIRE: return {1, .8f, .4f};
    case STONE: return scene == 4 ? ashlar(p, n, {.46f, .42f, .37f}, 1.0f, .5f) : scene == 0 ? ashlar(p, n, {.5f, .43f, .35f}, 1.1f, .55f) : scene == 1 ? ashlar(p, n, {.47f, .385f, .285f}, 1.5f, .7f) : ashlar(p, n, {.36f, .31f, .29f}, 1.5f, .72f);
    case PALE: return (scene == 0 ? V{.74f, .65f, .52f} : scene == 1 ? V{.58f, .49f, .37f} : V{.46f, .39f, .35f}) * (.8f + .35f * fbm(p * 2.2f, 4));
    case FLOOR: { int k = ((int)floorf((p.x + p.z) * .78f) + (int)floorf((p.x - p.z) * .78f)) & 1; float v = fbm(p * 1.7f + V{fbm(p * 3, 3) * 2, 0, 0}, 5); return k ? V{.6f, .52f, .4f} * (.75f + .5f * v) : V{.19f, .075f, .06f} * (.7f + .8f * v); }
    case GOLD: return {.95f, .68f, .27f}; case BRONZE: return {.5f, .33f, .13f};
    case RED: { V c = (scene == 0 || scene == 4 ? V{.36f, .02f, .026f} : V{.075f, .013f, .014f}) * (.6f + .8f * noise(p * 4)); return c; }
    case BLUE: return V{.022f, .03f, .052f} * (.6f + .8f * noise(p * 4));
    case ROOF: { int j = (int)floorf(p.y * 2.6f), i = (int)floorf((p.x + p.z) * 2.2f + (j & 1) * .5f); return (scene == 1 ? V{.085f, .105f, .14f} : V{.12f, .13f, .18f}) * (.72f + .55f * hashi(i, j, 2)); }
    case LEAF: { float v = fbm(p * (p.z < 26 ? 2.2f : .9f), 3); return mix(V{.028f, .045f, .018f}, V{.13f, .125f, .042f}, ss(.3f, .7f, v)); }
    case GRASS: { float v = fbm(p * .8f, 5); V c = mix(V{.06f, .07f, .028f}, V{.17f, .15f, .065f}, ss(.3f, .7f, v)); return mix(c, V{.36f, .29f, .18f}, ss(.78f, .6f, n.y) * .8f); }
    case WOOD: return V{.2f, .125f, .07f} * (.6f + .8f * fbm({p.x * 6, p.y * 1.1f, p.z * 6}, 4)); case DARK: return {.016f, .014f, .016f}; case IRON: return {.3f, .3f, .32f};
    case ROCK: return mix(V{.13f, .105f, .1f}, V{.3f, .25f, .22f}, fbm(p * 2.2f, 5)); case GLASS: return {.04f, .05f, .09f};
  }
  return {.5f, .5f, .5f};
}
struct Rng { uint32_t s; float f() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s & 0xffffff) / 16777216.f; } };
static V around(V n, Rng &r) { float a = r.f() * 6.2832f, z = r.f() * 2 - 1, k = sqrtf(max(0.f, 1 - z * z)); return norm(n * 1.001f + V{k * cosf(a), k * sinf(a), z}); }
static float fogTop(V p) { return -9.5f + 5.5f * (fbm({p.x * .028f, 0, p.z * .028f}, 5) - .5f) + 2.2f * (fbm({p.x * .11f, 2, p.z * .11f}, 4) - .5f); }

struct Px { V lit, paint, air, n; float z; };
static Px light(V o, V d, Rng &r) {
  V paint = {1, 1, 1}, face = d * -1;
  V L = {0, 0, 0}, L0 = {0, 0, 0}, T = {1, 1, 1}; float first = 0; const float FAR = scene == 0 || scene == 4 ? 70 : scene == 3 ? 30 : 420; V fogC = {0, 0, 0}; float fogA = 0;
  for (int b = 0; b < 4; b++) {
    Hit h; float t = march(o, d, b ? (scene ? 60.f : 45.f) : FAR, h, b == 0);
    if (!b) {
      first = t;
      if (scene == 0 || scene == 4) { // Dust in the sunlight.
        float sum = 0, end = min(t, 38.f); for (int i = 0; i < 14; i++) { V q = o + d * ((i + r.f()) / 14 * end); sum += shade(q, {0, 0, 0}, SUN, 22) * end / 14; } fogC = V{1.0f, .74f, .42f} * (sum * .037f) + V{.045f, .05f, .06f} * (1 - exp(-end * .02f)); fogA = 1 - exp(-end * .012f);
      } else if (scene == 1) { fogA = 1 - exp(-max(0.f, t - 25) * .0021f); fogC = mix(V{.62f, .6f, .62f}, V{1, .72f, .46f}, powf(max(dot(d, SUN), 0.f), 2)) * fogA; if (!h.m) fogA = 0, fogC = {0, 0, 0}; }
      else if (scene == 2) { // A sea of cloud: go down into it.
        float a = 1; V c = {0, 0, 0}; float t0 = d.y < -.005f ? max(2.f, (-4.5f - o.y) / d.y) : (d.y < .06f ? 60.f : 1e9f), q = t0 + r.f() * 2; for (int i = 0; i < 70 && q < min(t, 400.f); i++) { V p = o + d * q; float dt = 1 + q * .018f, dn = fogTop(p) - p.y; if (dn > 0) { float k = 1 - exp(-clampf(dn * .3f) * dt * .5f); float lit = clampf(.5f + (fogTop(p) - fogTop(p + V{SUN.x, 0, SUN.z} * 5)) * .32f - dn * .05f); V w = mix(V{.1f, .1f, .2f}, V{1.0f, .52f, .34f}, lit); w = mix(w, V{.8f, .42f, .3f}, ss(60, 380, q) * .75f); c = c + w * (a * k); a *= 1 - k; if (a < .02f) break; } q += dt; }
        float haze = h.m ? 1 - exp(-max(0.f, t - 20) * .0032f) : 0; V hc = mix(V{.24f, .17f, .26f}, V{.95f, .5f, .3f}, powf(max(dot(d, SUN), 0.f), 3)); fogC = c + hc * (a * haze); fogA = 1 - a * (1 - haze); }
    }
    if (!h.m) { V s = sky(d, b == 0); if (scene == 2 && b == 0) { // Far ridges under the sky.
        float az = atan2f(d.x, d.z); for (int k = 0; k < 4; k++) { float y = -.005f + (3 - k) * .024f + (fbm({az * (5 + k * 4) + k * 9, 0, 0}, 6) - .45f) * (.17f - k * .025f); s = mix(s, mix(V{.6f, .31f, .27f}, V{.13f, .1f, .19f}, k / 3.2f), ss(.0012f, -.0012f, d.y - y) * .93f); } }
      if (scene == 1 && b == 0) { float az = atan2f(d.x, d.z); for (int k = 0; k < 3; k++) { float y = .05f - k * .014f + (fbm({az * (3 + k * 3) + k * 5, 0, 0}, 6) - .45f) * (.1f - k * .02f); s = mix(s, mix(V{.66f, .6f, .6f}, V{.32f, .38f, .42f}, k / 2.f), ss(.0012f, -.0012f, d.y - y) * .9f); } }
      L = L + T * (b ? s * (scene == 0 ? .9f : 1.f) : s); break; }
    V p = o + d * t, n = normal(p, .0015f + t * .0004f); if (dot(n, d) > 0) n = n * -1;
    if (h.m == WATER) { V k = {p.x * 1.1f, 0, p.z * 2.6f}; float e = .06f, a = .05f / (1 + t * .02f); n = norm({(noise(k + V{e, 0, 0}) - noise(k)) / e * -a + (noise(k * 3.7f + V{e, 0, 0}) - noise(k * 3.7f)) / e * -a * .4f, 1, (noise(k + V{0, 0, e}) - noise(k)) / e * -a * 1.8f}); float f = .04f + .96f * powf(1 - clampf(-dot(n, d)), 5); d = norm(d - n * (2 * dot(d, n))); d.y = fabsf(d.y); L = L + T * V{.022f, .045f, .05f} * (1 - f); T = T * (.12f + .88f * f); o = p + n * .03f; continue; }
    V a = albedo(h.m, p, n); bool metal = h.m == GOLD || h.m == BRONZE; if (!b) { paint = a + V{.02f, .02f, .02f}; face = n; }
    if (h.m == RED || h.m == BLUE) { float w = powf(1 - clampf(-dot(n, d)), 3); a = a + a * (w * 1.6f); }
    float nl = dot(n, SUN); if (h.m == LEAF && nl < 0) nl = -nl * .35f; if (nl > 0) { float s = shade(p, n, norm(SUN + V{r.f() - .5f, r.f() - .5f, r.f() - .5f} * .022f), scene == 0 || scene == 4 ? 26 : 90); if (s > 0) { L = L + T * a * SUNC * (nl * (metal ? .45f : 1)); if (metal || (h.m == FLOOR && b == 0)) { V k = norm(SUN - d); L = L + T * (metal ? a : V{.25f, .25f, .25f}) * SUNC * (powf(max(dot(n, k), 0.f), metal ? 60 : 160) * 2.2f); } } }
    if (metal) { V m = d - n * (2 * dot(d, n)); d = norm(m + V{r.f() - .5f, r.f() - .5f, r.f() - .5f} * .35f); if (dot(d, n) < 0) d = d - n * (2 * dot(d, n)); T = T * a; }
    else if (h.m == FLOOR && r.f() < .05f + .6f * powf(1 - clampf(-dot(n, d)), 4)) { d = d - n * (2 * dot(d, n)); }
    else { T = T * a; d = around(n, r); }
    if (!b) L0 = L;
    if (h.m == FIRE) { L = L + T * V{2, 1.5f, .8f}; break; }
    o = p + n * .03f;
    if (b == 3) L = L + T * (scene == 0 ? V{.3f, .24f, .2f} : scene == 3 ? V{.05f, .05f, .06f} : V{.4f, .38f, .42f});
  }
  if (scene == 0 || scene == 4) { V g = L - L0; float m = max(g.x, max(g.y, g.z)); if (m > 1.1f) L = L0 + g * (1.1f / m); }
  L = L * (1 - fogA); return {{L.x / paint.x, L.y / paint.y, L.z / paint.z}, paint, fogC, face, first};
}
template <class F> static void rows(int h, F f) { atomic<int> y{0}; vector<thread> w; for (unsigned i = 0; i < max(1u, thread::hardware_concurrency()); i++) w.emplace_back([&] { for (int k; (k = y++) < h;) f(k); }); for (auto &t : w) t.join(); }

int main(int c, char **v) {
  string name = v[1]; scene = name == "vault" ? 0 : name == "estate" ? 1 : name == "tower" ? 2 : name == "crypt" ? 4 : 3; const int W = atoi(v[2]), H = scene == 3 ? W * 9 / 8 : W * 4 / 3, N = atoi(v[3]);
  V eye, to; float fov;
  if (scene == 0) { SUN = norm({1, 1.75f, -.72f}); SUNC = V{1, .76f, .46f} * 11; eye = {-.75f, 1.75f, 7.8f}; to = {.3f, 4.0f, 16.2f}; fov = .74f; }
  else if (scene == 1) { SUN = norm({-.86f, .33f, -.3f}); SUNC = V{1, .64f, .34f} * 4.0f; eye = {1.2f, 4.3f, -1.5f}; to = {3.6f, 11.0f, 60}; fov = .5f; }
  else if (scene == 4) { SUN = norm({-1, 1.5f, .35f}); SUNC = V{1, .84f, .58f} * 11; eye = {-.6f, 2.75f, -2.3f}; to = {.1f, 2.72f, 8}; fov = .47f; }
  else if (scene == 3) { SUN = norm({-.95f, .62f, -.62f}); SUNC = V{1, .76f, .46f} * 2.1f; eye = {0, 2.1f, -1.2f}; to = {0, 1.46f, 5.4f}; fov = .268f; }
  else { SUN = norm({-.93f, .24f, -.2f}); SUNC = V{1, .55f, .28f} * 5.2f; eye = {-.4f, 2.0f, 0}; to = {1.4f, 9.6f, 60}; fov = .56f; }
  V f = norm(to - eye), rt = norm(cross({0, 1, 0}, f)), up = cross(f, rt); vector<V> im(W * H); vector<Px> px(W * H);
  rows(H, [&](int y) { for (int x = 0; x < W; x++) { Rng r{(uint32_t)(y * W + x) * 2654435761u + 77u}; for (int k = 0; k < 6; k++) r.f(); Px s = {}; int n = 0;
    for (int i = 0; i < N; i++) { float u = (x + .5f + (r.f() + r.f() - 1) * .8f - W * .5f) / (H * .5f) * fov, w = (H * .5f - y - .5f + (r.f() + r.f() - 1) * .8f) / (H * .5f) * fov; Px l = light(eye, norm(f + rt * u + up * w), r); V e = l.lit * l.paint; float m = max(e.x, max(e.y, e.z)); if (!(m >= 0)) continue; if (m > 4) l.lit = l.lit * (4 / m); n++; s.lit = s.lit + l.lit; s.paint = s.paint + l.paint; s.air = s.air + l.air; s.n = s.n + l.n; s.z += l.z; }
    float k = 1.f / max(n, 1); px[y * W + x] = {s.lit * k, s.paint * k, s.air * k, s.n * k, s.z * k}; } });
  for (int step : {1, 2, 4, 8}) { vector<Px> was = px; rows(H, [&](int y) { for (int x = 0; x < W; x++) { const Px &a = was[y * W + x]; V l = {0, 0, 0}, g = {0, 0, 0}; float wl = 0, wg = 0;
    float la = dot(a.lit, {.3f, .5f, .2f}); for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { int X = x + i * step, Y = y + j * step; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const Px &q = was[Y * W + X]; float k = exp(-(i * i + j * j) * .35f); V dn = q.n - a.n; float dz = fabsf(q.z - a.z) / (a.z * .03f * step + .02f), lq = dot(q.lit, {.3f, .5f, .2f});
      float t = k * exp(-dot(dn, dn) * 22 - dz) * exp(-fabsf(lq - la) / (.12f + la * (3.2f / sqrtf(N)) / step + .1f / step)); l = l + q.lit * t; wl += t; t = k * (scene == 0 || scene == 4 ? 1.f : exp(-dz * 2)); g = g + q.air * t; wg += t; }
    // Sky, water and fog come out clean, and only the dust in the vault does not.
    if (min(a.paint.x, min(a.paint.y, a.paint.z)) < .99f) px[y * W + x].lit = l * (1 / wl);
    if (scene == 0 || scene == 4) px[y * W + x].air = g * (1 / wg); } }); }
  for (int i = 0; i < W * H; i++) im[i] = px[i].lit * px[i].paint + px[i].air;
  // To paint: a filmic curve, with deep but never black shadows.
  float ex = scene == 4 ? 1.75f : scene == 0 ? 1.5f : scene == 1 ? .78f : .95f; auto film = [](float x) { return clampf((x * (2.51f * x + .03f)) / (x * (2.43f * x + .59f) + .14f)); };
  for (auto &p : im) { p = p * ex; p = {powf(film(p.x), .4545f), powf(film(p.y), .4545f), powf(film(p.z), .4545f)}; }
  // Fine strokes: each spot takes the calmest of eight wedges round it, so edges stay sharp and flat parts turn to paint.
  auto strokes = [&](vector<V> &src, int R) { vector<V> out(W * H); rows(H, [&](int y) { for (int x = 0; x < W; x++) { V m[8] = {}; float q[8] = {}, n[8] = {};
    for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) { if (i * i + j * j > R * R) continue; V k = src[clamp(y + j, 0, H - 1) * W + clamp(x + i, 0, W - 1)]; float l = dot(k, k); int s = (int)((atan2f(j, i) + 3.14159f) / .7854f) & 7; for (int e = 0; e < 8; e++) if ((i | j) == 0 || e == s) { m[e] = m[e] + k; q[e] += l; n[e]++; } }
    V a = {0, 0, 0}; float t = 0; for (int e = 0; e < 8; e++) { V k = m[e] * (1 / n[e]); float vr = max(0.f, q[e] / n[e] - dot(k, k)), w = 1 / (1 + powf(vr * 900, 4)) + 1e-6f; a = a + k * w; t += w; } out[y * W + x] = a * (1 / t); } }); src = out; };
  vector<V> raw = im; strokes(im, max(2, W / 260)); for (int i = 0; i < W * H; i++) im[i] = mix(im[i], raw[i], .3f);
  // Edges drawn again, the weave of the canvas, and old varnish.
  vector<V> soft = im; rows(H, [&](int y) { for (int x = 0; x < W; x++) { V s = {0, 0, 0}; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) s = s + im[clamp(y + j, 0, H - 1) * W + clamp(x + i, 0, W - 1)]; soft[y * W + x] = s * .04f; } });
  FILE *o = fopen(v[4], "wb"); fprintf(o, "P6\n%d %d\n255\n", W, H);
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { int i = y * W + x; V p = im[i] + (im[i] - soft[i]) * .85f; float k = W / 900.f, br = (noise({x / k * .09f + y / k * .05f, y / k * .5f, 3}) - .5f) * .022f + (noise({x / k * .9f, y / k * .9f, 1}) - .5f) * .012f; float u = (x + .5f) / W - .5f, w = (y + .5f) / H - .5f, vg = 1 - .55f * powf(u * u * 1.6f + w * w * 1.3f, 1.2f); p = (p + V{br, br, br}) * vg; { float g = dot(p, {.3f, .55f, .15f}); p = mix({g, g, g}, p, .88f) * V{1.02f, 1, .955f}; } unsigned char q[3] = {(unsigned char)(clampf(p.x) * 255), (unsigned char)(clampf(p.y) * 255), (unsigned char)(clampf(p.z) * 255)}; fwrite(q, 1, 3, o); }
  fclose(o);
}

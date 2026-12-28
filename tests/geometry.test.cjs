const test = require('node:test');
const assert = require('node:assert');
const G = require('../video/assets/js/geometry.js');

const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const screen = (lines, part) => lines.filter((l) => l.part === part).flatMap((l) => l.pts);

test('the sphere center projects to the logo circle center', () => {
  assert.deepStrictEqual(G.project([0, 0, 0]), [953, 766]);
});

test('rotation preserves length', () => {
  assert.ok(Math.abs(Math.hypot(...G.rotate([3, 4, 12], 0.7, -0.4)) - 13) < 1e-9);
});

test('head-on, the sphere outline has the logo circle radius', () => {
  const r = Math.max(...screen(G.modelLines(0, 0), 'sphere').map((p) => dist(p, [953, 766])));
  assert.ok(Math.abs(r - 500) < 0.5, `radius ${r}`);
});

test('head-on, the cone base corners are the triangle corners', () => {
  const pts = screen(G.modelLines(0, 0), 'cone');
  for (const corner of [[452, 1632], [1454, 1632]]) {
    assert.ok(pts.some((p) => dist(p, corner) <= 2), `missing ${corner}`);
  }
});

test('the grid covers the whole sphere; the gap is cut from the picture', () => {
  const low = Math.max(...G.spherePolylines().flat().map((p) => p[1]));
  assert.ok(low > 499, `lowest point ${low}`);
});

test('turning the model hides some lines and shows others', () => {
  const lines = G.modelLines(0.6, -0.4);
  assert.ok(lines.some((l) => l.hidden) && lines.some((l) => !l.hidden));
});

const inside = (p, poly) => poly.reduce((odd, a, i) => {
  const b = poly[(i + 1) % poly.length];
  const crosses = (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
  return crosses ? !odd : odd;
}, false);
const toEdge = (p, poly) => Math.min(...poly.map((a, i) => {
  const b = poly[(i + 1) % poly.length];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const f = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return dist(p, [a[0] + f * dx, a[1] + f * dy]);
}));

test('head-on, the gap cut out of the sphere is the logo chevron', () => {
  const gap = G.gapShape(0, 0);
  for (const corner of [[953, 558], [619, 1136], [1287, 1136]]) {
    assert.ok(toEdge(corner, gap) < 3, `chevron misses ${corner}`);
  }
});

test('the gap stays between sphere and cone however the model is turned', () => {
  for (const [yaw, pitch] of [[0, 0], [1.1, -0.2], [2.9, -0.45], [5, -0.45]]) {
    const gap = G.gapShape(yaw, pitch);
    for (const p of G.shadeShapes(yaw, pitch).cone) {
      if (dist(p, [953, 766]) > 500) continue; // already clear of the sphere
      assert.ok(inside(p, gap) && toEdge(p, gap) > 80, `no gap at ${p} for ${yaw},${pitch}`);
    }
  }
});

test('the sphere never hides the cone', () => {
  const apex = G.project([0, 0, 0]);
  const front = G.modelLines(0.4, -0.45).filter((l) => l.part === 'cone' && !l.hidden);
  assert.ok(front.some((l) => l.pts.some((p) => dist(p, apex) < 20)), 'no line reaches the tip');
});

test('the cut sphere has rounded bottom corners and stays out of the gap', () => {
  const head = G.cutSphere(0, 0);
  for (const corner of [[619, 1136], [1287, 1136]]) {
    const near = Math.min(...head.map((p) => dist(p, corner)));
    assert.ok(near > 4 && near < 60, `corner ${corner} off by ${near}`);
  }
  for (const [yaw, pitch] of [[0, 0], [2.9, -0.45]]) {
    const gap = G.gapShape(yaw, pitch);
    for (const p of G.cutSphere(yaw, pitch)) {
      assert.ok(dist(p, [953, 766]) < 501, `outside the sphere at ${p}`);
      assert.ok(!inside(p, gap) || toEdge(p, gap) < 25, `in the gap at ${p}`);
    }
  }
});

test('the filled cone has a soft tip and corners, like the notch above it', () => {
  const out = G.roundCone(0, 0);
  for (const corner of [[953, 766], [452, 1632], [1454, 1632]]) {
    const near = Math.min(...out.map((p) => dist(p, corner)));
    assert.ok(near > 4 && near < 60, `corner ${corner} off by ${near}`);
  }
  // the notch apex is soft too
  assert.ok(Math.min(...G.cutSphere(0, 0).map((p) => dist(p, [953, 558]))) > 4);
});

test('the cone base is there to be seen through it when tilted', () => {
  const height = (pts) => Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
  assert.ok(height(G.shadeShapes(0, 0).base) < 1);
  assert.ok(height(G.shadeShapes(0, -0.45).base) > 300);
});


test('lines roughen by a little, each in its own way', () => {
  const pts = [[0, 0], [100, 0], [200, 0]];
  assert.deepStrictEqual(G.rough(pts, 3, 0), pts);
  const a = G.rough(pts, 3, 10);
  assert.notDeepStrictEqual(a, G.rough(pts, 4, 10));
  a.forEach((p, i) => assert.ok(dist(p, pts[i]) <= 15));
});

test('the cone keeps its side edges when turned', () => {
  const [yaw, pitch] = [0.6, -0.45];
  const apex = G.project([0, 0, 0]);
  const base = Array.from({ length: 720 }, (_, i) => {
    const a = (i / 720) * 2 * Math.PI;
    return G.project(G.rotate([501 * Math.cos(a), 866, 501 * Math.sin(a)], yaw, pitch));
  });
  const angle = (p) => Math.atan2(p[0] - apex[0], p[1] - apex[1]);
  const sorted = [...base].sort((a, b) => angle(a) - angle(b));
  const drawn = G.modelLines(yaw, pitch).filter((l) => l.part === 'cone').flatMap((l) => l.pts);
  for (const end of [sorted[0], sorted[sorted.length - 1]]) {
    // 0.8 of the way down the side, clear of the base ellipse
    const edge = [apex[0] + 0.8 * (end[0] - apex[0]), apex[1] + 0.8 * (end[1] - apex[1])];
    assert.ok(drawn.some((p) => dist(p, edge) < 9), `no side edge at ${edge}`);
  }
});

test('cone generators are evenly spaced', () => {
  // Head-on, sixteen generators cross the line 0.8 of the way down at nine places.
  const xs = G.modelLines(0, 0)
    .filter((l) => l.part === 'cone')
    .flatMap((l) => l.pts)
    .filter((p) => Math.abs(p[1] - (766 + 0.8 * 866)) < 7)
    .map((p) => Math.round(p[0]));
  const expected = Array.from({ length: 9 }, (_, i) => 953 + 0.8 * 501 * Math.cos((i * Math.PI) / 8));
  for (const x of xs) assert.ok(expected.some((e) => Math.abs(e - x) < 3), `stray generator at ${x}`);
  for (const e of expected) assert.ok(xs.some((x) => Math.abs(e - x) < 3), `missing generator at ${e}`);
});

test('the shaded cone seen head-on is the logo triangle', () => {
  const hull = G.shadeShapes(0, 0).cone;
  for (const corner of [[953, 766], [452, 1632], [1454, 1632]]) {
    assert.ok(hull.some((p) => dist(p, corner) <= 2), `missing ${corner}`);
  }
  for (const p of hull) assert.ok(p[1] <= 1634 && p[1] >= 764);
});

test('the shaded sphere has the logo circle radius', () => {
  const r = Math.max(...G.shadeShapes(0.4, -0.45).sphere.map((p) => dist(p, [953, 766])));
  assert.ok(Math.abs(r - 500) < 1, `radius ${r}`);
});

test('the spinning edge wipes from the right of the disk to the left', () => {
  const xs = (sweep) => G.ringHalf(sweep).map((p) => p[0]);
  assert.ok(Math.abs(Math.max(...xs(0)) - (953 + 930)) < 0.1);
  assert.ok(Math.abs(Math.min(...xs(1)) - (953 - 930)) < 0.1);
  for (const x of xs(0.5)) assert.ok(Math.abs(x - 953) < 1e-6);
});

test('the grid is dense from the start', () => {
  assert.strictEqual(G.spherePolylines().length, 24 + 11);
  const generators = G.modelLines(0, 0).filter((l) => l.id >= 3000 && l.id < 4000).map((l) => l.id);
  assert.strictEqual(new Set(generators).size, 16);
});

const TRIANGLE = [[[953, 764], [452, 1632]], [[452, 1632], [1454, 1632]], [[1454, 1632], [953, 764]]];

test('puffing rounds the corners and swells the edges a little', () => {
  const out = G.puff(TRIANGLE, 14);
  for (const corner of [[953, 764], [452, 1632], [1454, 1632]]) {
    const nearest = Math.min(...out.map((p) => dist(p, corner)));
    assert.ok(nearest > 3 && nearest < 40, `corner ${corner} off by ${nearest}`);
  }
  const bottom = Math.max(...out.map((p) => p[1]));
  assert.ok(bottom > 1638 && bottom < 1650, `base reaches ${bottom}`);
  assert.ok(dist(out[0], [953, 764]) < 60, 'stroke should start at the tip');
});

test('the logo is only slightly soft', () => {
  assert.ok(G.SOFT.circle <= 7 && G.SOFT.triangle <= 8);
});

test('the wobble is small, moving and loops after 10 s', () => {
  const pts = [[452, 1632], [953, 266], [1454, 1632]];
  const at = (t) => G.squish(pts, t);
  at(2).forEach((p, i) => assert.ok(dist(p, pts[i]) <= 7.2));
  assert.ok(dist(at(2)[0], at(3)[0]) > 0.5);
  at(0).forEach((p, i) => assert.ok(dist(p, at(10)[i]) < 1e-6));
});

test('the ring keeps the same gap above the circle and below both corners', () => {
  const circle = Array.from({ length: 200 }, (_, i) => {
    const a = (i / 200) * 2 * Math.PI;
    return [953 + 500 * Math.cos(a), 766 + 500 * Math.sin(a)];
  });
  const reach = (pts) => Math.max(...pts.map((p) => dist(p, [G.DISK.x, G.DISK.y])));
  const top = reach(G.puff([circle], 0));
  const corners = reach(G.puff(TRIANGLE, 14));
  assert.ok(Math.abs(top - corners) < 12, `top ${top}, corners ${corners}`);
  // the figure is drawn smaller than its own coordinates, about the ring's center
  assert.ok(G.DISK.r - G.FIT * Math.max(top, corners) > 200, 'gap to the ring is too tight');
});

test('the far half of the ring mirrors the near half, and they swap in one turn', () => {
  for (const sweep of [0, 0.3, 1]) {
    G.ringFar(sweep).forEach(([x, y], i) => {
      const [nx, ny] = G.ringHalf(sweep)[i];
      assert.ok(Math.abs(x + nx - 2 * 953) < 1e-6 && y === ny);
    });
  }
  G.ringFar(0).forEach(([x], i) => assert.ok(Math.abs(x - G.ringHalf(1)[i][0]) < 1e-6));
});

test('the turning model stays inside the ring', () => {
  for (let i = 0; i <= 20; i++) {
    const lines = G.modelLines((i / 20) * 2 * Math.PI, -0.45);
    for (const p of lines.flatMap((l) => l.pts)) assert.ok(dist(p, [G.DISK.x, G.DISK.y]) < 800);
  }
});

test('the frame hugs the ring, with room only for its stroke and wobble', () => {
  const html = require('node:fs').readFileSync(`${__dirname}/../video/compositions/loop.html`, 'utf8');
  const [x, y, w, h] = html.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const half = G.DISK.r + 3 + 5; // half the stroke, and the most the wobble moves
  assert.deepStrictEqual([x, y, w, h], [G.DISK.x - half, G.DISK.y - half, 2 * half, 2 * half]);
});

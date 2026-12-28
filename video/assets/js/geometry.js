// Model geometry in the pixel coordinates of the original logo image (not in this repo).
// 3D origin is the sphere center, y points down, z points toward the viewer.
(function (root) {
  const CENTER = [953, 766];
  const DISK = { x: 953, y: 1030, r: 930 }; // the ring around the figure
  const LOOP = 10; // seconds
  const R = 500; // sphere radius
  const CONE_R = 501;
  const CONE_H = 866;
  const SIN30 = 0.5;
  const COS30 = Math.sqrt(3) / 2;
  const FIT = 0.9; // the figure's size about the ring's center, leaving room around it
  const GAP_APEX = 206; // the logo's chevron apex, above the sphere center
  const SOFT = { circle: 5, triangle: 6 }; // how far the logo's edges swell

  function rotate([x, y, z], yaw, pitch) {
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
    const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
    return [x1, y * Math.cos(pitch) - z1 * Math.sin(pitch), y * Math.sin(pitch) + z1 * Math.cos(pitch)];
  }

  function unrotate(p, yaw, pitch) {
    const [x, y, z] = rotate(p, 0, -pitch);
    return rotate([x, y, z], -yaw, 0);
  }

  const project = ([x, y]) => [CENTER[0] + x, CENTER[1] + y];
  const range = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
  const onSphere = (lat, lon) => [
    R * Math.cos(lat) * Math.cos(lon),
    R * Math.sin(lat),
    R * Math.cos(lat) * Math.sin(lon),
  ];

  // count values, step apart.
  const every = (count, step) => Array.from({ length: count }, (_, i) => i * step);

  function spherePolylines() {
    const lines = [];
    const keep = (id, pts) => lines.push(Object.assign(pts, { id }));
    every(24, Math.PI / 12).forEach((lon, i) => {
      keep(i, range(90).map((u) => onSphere(u * Math.PI - Math.PI / 2, lon)));
    });
    // the parallels between the poles
    every(12, Math.PI / 12).slice(1).forEach((up, i) => {
      keep(1000 + i, range(120).map((u) => onSphere(up - Math.PI / 2, u * 2 * Math.PI)));
    });
    return lines;
  }

  // Outward normal of a downward-opening 30 degree cone at azimuth phi.
  const coneNormal = (phi) => [Math.cos(phi) * COS30, -SIN30, Math.sin(phi) * COS30];
  const basePoint = (phi) => [CONE_R * Math.cos(phi), CONE_H, CONE_R * Math.sin(phi)];

  // Azimuths of the cone's two side edges as seen from this view.
  function coneSilhouette(yaw, pitch) {
    const [x, y, z] = unrotate([0, 0, 1], yaw, pitch);
    const c = (y * SIN30) / COS30 / Math.hypot(x, z);
    if (Math.abs(c) > 1) return [];
    return [Math.atan2(z, x) - Math.acos(c), Math.atan2(z, x) + Math.acos(c)];
  }

  // Each entry: { part, id, pts: 3D points, away: point => facing away }.
  function solidLines(yaw, pitch) {
    const facesAway = (v) => rotate(v, yaw, pitch)[2] < -1e-6;
    const out = [];
    const add = (part, id, pts, away) => out.push({ part, id, pts, away });

    for (const pts of spherePolylines()) add('sphere', pts.id, pts, facesAway);
    const outline = range(180).map((u) =>
      unrotate([R * Math.cos(u * 2 * Math.PI), R * Math.sin(u * 2 * Math.PI), 0], yaw, pitch));
    add('sphere', 2000, outline, () => false);

    // The two side edges, then a ring of generators that turns with the model.
    // The gap keeps the sphere clear of the cone, so it never hides any of it.
    const generator = (phi) => range(60).map((u) => basePoint(phi).map((v) => v * u));
    coneSilhouette(yaw, pitch).forEach((phi, i) => add('cone', 5000 + i, generator(phi), () => false));
    every(16, Math.PI / 8).forEach((phi, i) => {
      add('cone', 3000 + i, generator(phi), () => facesAway(coneNormal(phi)));
    });
    const baseShows = rotate([0, 1, 0], yaw, pitch)[2] > 0;
    add('cone', 4000, range(120).map((u) => basePoint(u * 2 * Math.PI)), (p) =>
      !baseShows && facesAway(coneNormal(Math.atan2(p[2], p[0]))));
    return out;
  }

  function modelLines(yaw, pitch) {
    const lines = [];
    for (const { part, id, pts, away } of solidLines(yaw, pitch)) {
      let run = null;
      pts.forEach((p) => {
        const hidden = away(p);
        const s = project(rotate(p, yaw, pitch));
        if (!run || hidden !== run.hidden) {
          if (run) run.pts.push(s);
          run = { part, id, hidden, pts: [s] };
          lines.push(run);
        } else run.pts.push(s);
      });
    }
    return lines.filter((l) => l.pts.length > 1);
  }

  // Convex hull (monotone chain) of screen points.
  function hull(points) {
    const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
      const out = [];
      for (const p of list) {
        while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
        out.push(p);
      }
      out.pop();
      return out;
    };
    return [...half(pts), ...half(pts.reverse())];
  }

  // Outlines of the two solids, for shading.
  function shadeShapes(yaw, pitch) {
    const screen = (p) => project(rotate(p, yaw, pitch));
    const outline = range(360).map((u) =>
      unrotate([R * Math.cos(u * 2 * Math.PI), R * Math.sin(u * 2 * Math.PI), 0], yaw, pitch));
    const sphere = outline.map(screen);
    const cone = hull([[0, 0, 0], ...range(720).map((u) => basePoint(u * 2 * Math.PI))].map(screen));
    const base = range(360).map((u) => screen(basePoint(u * 2 * Math.PI)));
    return { sphere, cone, base };
  }

  // The cone's outline with its tip and corners softened.
  const roundCone = (yaw, pitch) => puff([shadeShapes(yaw, pitch).cone], 0);

  // What the gap leaves of the sphere, as one outline with soft corners.
  function cutSphere(yaw, pitch) {
    const gap = gapShape(yaw, pitch);
    const inGap = (p) => gap.every((a, i) => {
      const b = gap[(i + 1) % gap.length];
      return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0;
    });
    const [cx, cy] = project([0, 0, 0]);
    const inSphere = (p) => Math.hypot(p[0] - cx, p[1] - cy) <= R;
    // Starts a closed run of points where it leaves the part to be dropped.
    const kept = (pts, keep) => {
      const from = pts.findIndex((p, i) => keep(p) && !keep(pts[(i + pts.length - 1) % pts.length]));
      return [...pts.slice(from), ...pts.slice(0, from)].filter(keep);
    };
    const arc = kept(shadeShapes(yaw, pitch).sphere.slice(1), (p) => !inGap(p));
    const edge = gap.flatMap((a, i) => {
      const b = gap[(i + 1) % gap.length];
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
      return Array.from({ length: steps }, (_, k) =>
        [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]);
    });
    const notch = kept(edge, inSphere);
    const end = arc[arc.length - 1];
    const far = (p) => Math.hypot(p[0] - end[0], p[1] - end[1]);
    if (far(notch[0]) > far(notch[notch.length - 1])) notch.reverse();
    return puff([arc, notch], 0);
  }

  // The band the logo leaves empty: a wider cone, its apex above the triangle's,
  // as seen from this view. Nothing of the sphere is shown inside it.
  function gapShape(yaw, pitch) {
    const deep = 1100;
    const rim = (deep + GAP_APEX) * Math.tan(Math.PI / 6);
    return hull([[0, -GAP_APEX, 0], ...range(720).map((u) =>
      [rim * Math.cos(u * 2 * Math.PI), deep, rim * Math.sin(u * 2 * Math.PI)])]
      .map((p) => project(rotate(p, yaw, pitch))));
  }

  // A hand-drawn waver on a line; amount is in pixels.
  function rough(pts, id, amount) {
    return pts.map(([x, y], j) => [
      x + amount * Math.sin(j * 0.21 + id * 2.4),
      y + amount * Math.sin(j * 0.17 + id * 4.1),
    ]);
  }

  // The near half of the ring's edge as it spins about its vertical axis:
  // sweep 0 is the right half, sweep 1 the left half.
  function ringHalf(sweep) {
    return range(120).map((u) => {
      const a = (u - 0.5) * Math.PI;
      return [DISK.x + DISK.r * Math.cos(a) * Math.cos(Math.PI * sweep), DISK.y + DISK.r * Math.sin(a)];
    });
  }

  // The other half, behind the figure.
  const ringFar = (sweep) => ringHalf(sweep).map(([x, y]) => [2 * DISK.x - x, y]);

  const lengthOf = (pts) =>
    pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

  // Evenly spaced points along a polyline.
  function resample(pts, count) {
    const step = lengthOf(pts) / count;
    const out = [];
    let want = 0;
    let done = 0;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (out.length < count && want <= done + len) {
        const f = len ? (want - done) / len : 0;
        out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        want += step;
      }
      done += len;
    }
    return out;
  }

  // A closed outline made soft: straight edges swell outward by up to bulge and
  // the corners are rounded. segments are polylines that join end to start.
  function puff(segments, bulge) {
    const all = segments.flat();
    const area = all.reduce((sum, p, i) => {
      const q = all[(i + 1) % all.length];
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0);
    const out = area > 0 ? 1 : -1;
    const swollen = segments.map((seg) => {
      if (seg.length !== 2) return seg;
      const [a, b] = seg;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const len = Math.hypot(dx, dy);
      return range(60).map((u) => {
        const h = bulge * Math.sin(Math.PI * u) * out;
        return [a[0] + dx * u + (dy / len) * h, a[1] + dy * u - (dx / len) * h];
      });
    }).flat();
    const even = resample([...swollen, swollen[0]], 360);
    const reach = 4;
    return even.map((_, i) => {
      let x = 0;
      let y = 0;
      for (let k = -reach; k <= reach; k++) {
        const p = even[(i + k + even.length) % even.length];
        x += p[0];
        y += p[1];
      }
      return [x / (2 * reach + 1), y / (2 * reach + 1)];
    });
  }

  // A slow jelly-like wobble shared by the figure and the ring. Loops with the video.
  function squish(points, time) {
    const cycle = (2 * Math.PI * (((time % LOOP) + LOOP) % LOOP)) / LOOP;
    return points.map(([x, y]) => [
      x + 4 * Math.sin(y / 170 + 5 * cycle) + Math.sin(y / 63 - 7 * cycle),
      y + 4 * Math.sin(x / 190 + 4 * cycle) + Math.sin(x / 71 - 6 * cycle),
    ]);
  }

  const api = {
    DISK, FIT, SOFT, gapShape, cutSphere, roundCone, rough, puff, squish, CENTER, R, rotate, project, spherePolylines, modelLines, shadeShapes, ringHalf, ringFar };
  if (typeof module !== 'undefined') module.exports = api;
  else root.LogoGeo = api;
})(typeof window !== 'undefined' ? window : globalThis);

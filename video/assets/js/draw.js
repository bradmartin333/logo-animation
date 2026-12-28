// Draws one LogoState onto the scene's SVG. Coordinates are as in geometry.js.
(function (root) {
  const G = root.LogoGeo;
  const [CX, CY] = G.CENTER;
  const R = G.R;

  const d = (pts) => 'M' + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L');
  const lerp = (a, b, x) => a + (b - a) * x;
  const mix = (a, b, x) => [lerp(a[0], b[0], x), lerp(a[1], b[1], x)];

  const APEX = [953, 764];
  const B = [452, 1632];
  const C = [1454, 1632];
  const LEFT = [619, 1136];
  const TIP = [953, 558];
  const RIGHT = [1287, 1136];

  // The circle from the right end of the chevron, over the top, to the left end.
  const arc = Array.from({ length: 121 }, (_, i) => {
    const from = Math.atan2(RIGHT[1] - CY, RIGHT[0] - CX);
    const to = Math.atan2(LEFT[1] - CY, LEFT[0] - CX) - 2 * Math.PI;
    const a = lerp(from, to, i / 120);
    return [CX + R * Math.cos(a), CY + R * Math.sin(a)];
  });

  // The two logo shapes as soft outlines, shared by the fill and the drawing.
  const close = (pts) => [...pts, pts[0]];
  const circlePiece = close(G.puff([arc, [LEFT, TIP], [TIP, RIGHT]], G.SOFT.circle));
  const triangle = close(G.puff([[APEX, B], [B, C], [C, APEX]], G.SOFT.triangle));

  // The first fraction f of a polyline, ending on the exact point.
  function upTo(pts, f) {
    const lengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    let left = f * lengths.reduce((a, b) => a + b, 0);
    for (let i = 0; i < lengths.length; i++) {
      if (left <= lengths[i]) return [...pts.slice(0, i + 1), mix(pts[i], pts[i + 1], left / lengths[i])];
      left -= lengths[i];
    }
    return pts;
  }

  // How strongly the whole sphere shows behind the wireframe; 0 turns it off.
  const BACK_GRID = 0.28;

  // The solids, both as wireframe and as flat fill; the ring decides which shows.
  function drawModel(svg, state, soft) {
    const set = (k, name, value) => svg.querySelector('[data-k="' + k + '"]').setAttribute(name, value);
    const { yaw, pitch } = state;
    const waver = 9;

    const paths = { sphere: '', cone: '' };
    for (const l of G.modelLines(yaw, pitch)) {
      if (!l.hidden) paths[l.part] += d(soft(G.rough(l.pts, l.id, waver)));
    }
    const outlines = {
      sphere: d(soft(G.cutSphere(yaw, pitch))) + 'Z',
      cone: d(soft(G.roundCone(yaw, pitch))) + 'Z',
    };
    set('cone-base', 'd', d(soft(G.shadeShapes(yaw, pitch).base)) + 'Z');
    for (const part of ['sphere', 'cone']) {
      set(`${part}-lines`, 'd', paths[part]);
      set(`${part}-clip`, 'd', outlines[part]);
      set(`${part}-shape`, 'd', outlines[part]);
      set(`${part}-tint`, 'd', outlines[part]);
      // Edges are drawn apart from the wavering grid, so none ever goes missing.
      set(`${part}-edge`, 'd', outlines[part]);
    }

    // The whole sphere, front and back, faintly behind: its shape carries on
    // through the gap.
    set('ghost', 'd', G.modelLines(yaw, pitch).filter((l) => l.part === 'sphere')
      .map((l) => d(soft(l.pts))).join(''));
    set('ghost', 'opacity', BACK_GRID);
  }

  function draw(svg, state, time) {
    const el = (k) => svg.querySelector('[data-k="' + k + '"]');
    const set = (k, name, value) => el(k).setAttribute(name, value);
    const { stage, sweep, fill, scale } = state;
    const soft = (pts) => G.squish(pts, time);

    // The ring, part way through one of its turns or at rest.
    const turn = stage === 'toWire' ? sweep : stage === 'toFill' ? fill : 0;
    const edge = soft(G.ringHalf(turn));
    const far = soft(G.ringFar(turn));
    set('ring-near', 'd', d(edge));
    set('ring-far', 'd', d(far));
    // what the ring encloses: down the near half and back up the far one
    set('disk', 'd', d([...edge, ...[...far].reverse()]) + 'Z');

    // Which layer shows on which side of the ring's near edge.
    const side = (x) => d([[G.DISK.x, -600], ...edge, [G.DISK.x, 2600], [x, 2600], [x, -600]]) + 'Z';
    set('wipe-new', 'd', side(2600));
    set('wipe-old', 'd', side(-600));
    const clip = (k, value) => (value ? set(k, 'clip-path', value) : el(k).removeAttribute('clip-path'));
    const wiping = stage === 'toWire';
    const filling = stage === 'toFill';
    clip('strokes', wiping ? 'url(#clip-old)' : null);

    const shown = stage !== 'flat' && stage !== 'draw' && scale > 0;
    // the last sliver of the model hands over to the dot
    set('model', 'opacity', shown ? Math.min(1, scale / 0.06).toFixed(3) : 0);
    clip('model', wiping ? 'url(#clip-new)' : null);
    set('fills', 'opacity', fill > 0 ? 1 : 0);
    clip('fills', filling ? 'url(#clip-new)' : null);
    // the ring's second turn swaps the wireframe for the fill
    set('wire', 'opacity', fill < 1 ? 1 : 0);
    clip('wire', filling ? 'url(#clip-old)' : null);
    if (shown) drawModel(svg, state, soft);
    // Zoom out until the model is a point at the triangle's tip.
    const zoom = `translate(${APEX}) scale(${scale.toFixed(4)}) translate(${-APEX[0]},${-APEX[1]})`;
    svg.querySelectorAll('.solid').forEach((g) => g.setAttribute('transform', zoom));
    // The drawing: the triangle from its point and the circle from its own
    // start, each in one stroke and in step.
    const [from] = soft([triangle[0]]);
    set('dot', 'opacity', state.dot.toFixed(3));
    set('dot', 'cx', from[0]);
    set('dot', 'cy', from[1]);
    const { draw: progress } = state;
    set('triangle', 'd', progress.triangle > 0 ? d(soft(upTo(triangle, progress.triangle))) : '');
    const drawn = progress.circle > 0 ? soft(upTo(circlePiece, progress.circle)) : [];
    set('arc', 'd', drawn.length ? d(drawn) : '');
    // the circle's point rests at the end of its stroke until it has faded
    const pen = progress.circle > 0 ? drawn[drawn.length - 1] : null;
    set('pen-tip', 'opacity', pen ? state.dot.toFixed(3) : 0);
    if (pen) {
      set('pen-tip', 'cx', pen[0]);
      set('pen-tip', 'cy', pen[1]);
    }
  }

  root.LogoDraw = { draw };
})(window);

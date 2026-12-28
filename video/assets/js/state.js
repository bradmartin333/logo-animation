// Everything that changes over the 10 s loop, as a pure function of time.
(function (root) {
  const DURATION = 10;

  // Smoothstep from 0 at time a to 1 at time b.
  function ramp(t, a, b) {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return x * x * (3 - 2 * x);
  }

  // Like ramp, but with a much gentler start and finish.
  function glide(t, a, b) {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return x * x * x * (x * (6 * x - 15) + 10);
  }

  // From rest at time a, gathering speed all the way to 1 at time b.
  function rush(t, a, b, power) {
    const x = (t - a) / (b - a);
    // the last step counts as arrived, whatever the rounding says
    return x > 1 - 1e-9 ? 1 : Math.max(0, x) ** power;
  }

  // Each stage starts at the given time.
  const STAGES = [['flat', 0], ['toWire', 0.5], ['orbit', 2.3], ['toFill', 4.1], ['filled', 5.7],
    ['zoom', 6.7], ['draw', 8.4]];

  function stateAt(time) {
    const t = ((time % DURATION) + DURATION) % DURATION;
    const stage = STAGES.filter(([, at]) => t >= at).pop()[0];
    // The drawing is the logo at rest: it stays, with its point, until the wipe.
    const held = stage === 'flat' || stage === 'toWire';
    const drawn = held ? 1 : stage === 'draw' ? ramp(t, 8.5, 9.6) : 0;
    // Zoom out, faster and faster, to a point.
    const scale = 1 - rush(t, 6.7, 8.4, 3);
    return {
      stage,
      // The ring's two turns: the first leaves the wireframe, the second the fill.
      sweep: stage === 'toWire' ? ramp(t, 0.5, 2.3) : 0,
      fill: ramp(t, 4.1, 5.7),
      // Theta runs from the ring's first turn until the zoom reaches its point.
      yaw: (2 * Math.PI * rush(t, 0.5, 8.4, 2)) % (2 * Math.PI),
      pitch: 0 - 0.45 * (glide(t, 0.8, 4.1) - rush(t, 5.7, 8.4, 3)),
      scale,
      // The points the strokes are drawn with: they fade just as the strokes close.
      dot: stage === 'draw' ? 1 - ramp(t, 9.45, 9.85) : held ? 0 : Math.max(0, 1 - scale / 0.5),
      draw: { triangle: drawn, circle: drawn },
    };
  }

  const api = { DURATION, stateAt };
  if (typeof module !== 'undefined') module.exports = api;
  else root.LogoState = api;
})(typeof window !== 'undefined' ? window : globalThis);

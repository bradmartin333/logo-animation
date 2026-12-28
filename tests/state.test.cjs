const test = require('node:test');
const assert = require('node:assert');
const { DURATION, stateAt } = require('../video/assets/js/state.js');

test('the loop is 10 s and ends in the state it starts in', () => {
  assert.strictEqual(DURATION, 10);
  assert.deepStrictEqual(stateAt(0), stateAt(10));
  assert.deepStrictEqual(stateAt(0).draw, { triangle: 1, circle: 1 });
});

test('the beats come in order', () => {
  const stages = [0.2, 1, 3, 5, 6, 8, 9].map((t) => stateAt(t).stage);
  assert.deepStrictEqual(stages, ['flat', 'toWire', 'orbit', 'toFill', 'filled', 'zoom', 'draw']);
});

test('the ring turns once to wipe in the wireframe', () => {
  assert.ok(stateAt(0.5).sweep < 0.01 && stateAt(2.29).sweep > 0.99);
});

test('the fill follows a second turn, made at the steepest tilt', () => {
  assert.strictEqual(stateAt(4.1).fill, 0);
  assert.strictEqual(stateAt(5.7).fill, 1);
  assert.ok(stateAt(4.9).fill > 0.4 && stateAt(4.9).fill < 0.6);
  for (let t = 4.1; t <= 5.7; t += 0.1) assert.ok(stateAt(t).pitch < -0.449, `pitch at ${t}`);
});

test('the filled figure is held before the zoom', () => {
  for (const t of [5.7, 6.2, 6.69]) {
    assert.strictEqual(stateAt(t).fill, 1);
    assert.strictEqual(stateAt(t).scale, 1);
  }
});

test('theta turns from the first ring turn until the point collapses', () => {
  assert.strictEqual(stateAt(0.5).yaw, 0);
  let last = stateAt(1.5);
  let turned = 0;
  for (let t = 1.55; t <= 8.35; t += 0.05) {
    const s = stateAt(t);
    const step = (s.yaw - last.yaw + 2 * Math.PI) % (2 * Math.PI);
    assert.ok(step > 0.003, `stalled at ${t.toFixed(2)}`);
    turned += step;
    last = s;
  }
  assert.ok(turned > 0.9 * 2 * Math.PI, `turned ${turned}`);
  assert.ok(stateAt(7.5).pitch < -0.3, 'still tilted into the zoom');
  assert.ok(Math.abs(stateAt(8.4).pitch) < 0.01 && stateAt(8.4).yaw < 0.01);
});

test('the zoom out gathers speed into the point', () => {
  assert.strictEqual(stateAt(6.7).scale, 1);
  assert.strictEqual(stateAt(8.4).scale, 0);
  let last = 0;
  for (let f = 168; f < 209; f++) {
    const step = stateAt(f / 25).scale - stateAt((f + 1) / 25).scale;
    assert.ok(step >= last - 1e-9 && step <= 0.075, `frame ${f}: ${step} after ${last}`);
    last = step;
  }
  assert.ok(stateAt(7.5).dot === 0, 'the point waits until the figure is small');
  assert.ok(stateAt(8.4).dot > 0.9);
  assert.deepStrictEqual(stateAt(8.4).draw, { triangle: 0, circle: 0 });
});

test('the outline is drawn in step, then held until the wipe', () => {
  for (let t = 8.4; t < 10; t += 0.04) {
    assert.strictEqual(stateAt(t).draw.triangle, stateAt(t).draw.circle);
  }
  for (const at of [9.6, 9.9, 0, 0.5, 2]) {
    assert.deepStrictEqual(stateAt(at).draw, { triangle: 1, circle: 1 }, `drawing at ${at}`);
  }
});

test('both drawing points fade just as the strokes close', () => {
  for (const at of [8.6, 9.4]) assert.strictEqual(stateAt(at).dot, 1, `point at ${at}`);
  const half = stateAt(9.65).dot;
  assert.ok(half > 0.2 && half < 0.8, `${half}`);
  assert.strictEqual(stateAt(9.86).dot, 0);
  for (const at of [0, 1, 3, 5, 6]) assert.strictEqual(stateAt(at).dot, 0, `point at ${at}`);
});

test('no visible value jumps between frames, including the seam', () => {
  const frames = DURATION * 20;
  const near = (a, b, label) => assert.ok(Math.abs(a - b) <= 0.19, `${label} ${a} -> ${b}`);
  for (let f = 0; f < frames; f++) {
    const a = stateAt(f / 20);
    const b = stateAt(((f + 1) % frames) / 20);
    const d = Math.abs(a.yaw - b.yaw);
    assert.ok(Math.min(d, 2 * Math.PI - d) <= 0.19, `frame ${f} yaw`);
    near(a.pitch, b.pitch, `frame ${f} pitch`);
    // these are reset while the model is hidden
    if (b.stage !== 'flat') for (const k of ['scale', 'fill']) near(a[k], b[k], `frame ${f} ${k}`);
    if (a.stage === b.stage) near(a.sweep, b.sweep, `frame ${f} sweep`);
    // the outline and point leave with the wipe, which hides them by then
    if (!(a.stage === 'toWire' && b.stage === 'orbit')) {
      near(a.dot, b.dot, `frame ${f} dot`);
      for (const k of Object.keys(a.draw)) near(a.draw[k], b.draw[k], `frame ${f} ${k}`);
    }
  }
});

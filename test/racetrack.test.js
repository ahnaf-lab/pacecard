'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  computeDistance,
  distanceToPosition,
  describeStatus,
  renderRacetrackFrame,
} = require('../src/racetrack');

test('computeDistance divides elapsed time by pace, and guards bad input', () => {
  assert.equal(computeDistance(1000, 100), 10);
  assert.equal(computeDistance(1000, 0), 0);
  assert.equal(computeDistance(0, 100), 0);
  assert.equal(computeDistance(1000, null), 0);
  assert.equal(computeDistance(NaN, 100), 0);
});

test('distanceToPosition scales relative to the current leader and clamps', () => {
  assert.equal(distanceToPosition(10, 10, 21), 20);
  assert.equal(distanceToPosition(5, 10, 21), 10);
  assert.equal(distanceToPosition(0, 0, 21), 0);
  assert.equal(distanceToPosition(999, 10, 21), 20);
});

test('describeStatus reports ahead, behind, or even', () => {
  assert.equal(describeStatus(5, 2), 'ahead of your typical pace');
  assert.equal(describeStatus(2, 5), 'behind your typical pace');
  assert.equal(describeStatus(3, 3), 'even with your typical pace');
});

test('renderRacetrackFrame is a pure function of (current, baseline)', () => {
  const current = { elapsedMs: 10000, avgLatencyMs: 100 };
  const baseline = { median: 200 };

  const frameA = renderRacetrackFrame(current, baseline, { width: 11 });
  const frameB = renderRacetrackFrame(current, baseline, { width: 11 });

  assert.equal(frameA, frameB);

  const lines = frameA.split('\n');
  assert.equal(lines.length, 3);
  // Faster pace (100ms) covers twice the distance of baseline (200ms) in
  // the same elapsed time, so the current racer leads at the far right.
  assert.equal(lines[0], 'you  ----------C|');
  assert.equal(lines[1], 'past -----B-----|');
  assert.equal(lines[2], 'ahead of your typical pace');
});

test('renderRacetrackFrame falls back to both racers at the start line with no data', () => {
  const frame = renderRacetrackFrame({}, {}, { width: 5 });
  const lines = frame.split('\n');

  assert.equal(lines[0], 'you  C----|');
  assert.equal(lines[1], 'past B----|');
  assert.equal(lines[2], 'even with your typical pace');
});

test('renderRacetrackFrame rejects a non-positive width', () => {
  assert.throws(() => renderRacetrackFrame({}, {}, { width: 0 }), RangeError);
});

test('renderRacetrackFrame supports custom labels', () => {
  const frame = renderRacetrackFrame(
    { elapsedMs: 1000, avgLatencyMs: 50 },
    { median: 50 },
    { width: 5, currentLabel: 'now', baselineLabel: 'avg' }
  );
  const lines = frame.split('\n');

  assert.ok(lines[0].startsWith('now '));
  assert.ok(lines[1].startsWith('avg '));
});

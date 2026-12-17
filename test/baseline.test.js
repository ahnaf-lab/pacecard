'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  computeStats,
  computeRollingBaseline,
  computeRollingBaselinesByTool,
} = require('../src/baseline');

function sample(sessionId, toolName, startTime, latencyMs) {
  return { sessionId, toolName, startTime, latencyMs };
}

test('computeStats returns median and IQR for a known data set', () => {
  const stats = computeStats([10, 20, 30, 40, 50, 60, 70, 80]);

  assert.equal(stats.count, 8);
  assert.equal(stats.median, 45);
  assert.equal(stats.q1, 27.5);
  assert.equal(stats.q3, 62.5);
  assert.equal(stats.iqr, 35);
});

test('computeStats ignores non-numeric values and handles empty input', () => {
  const stats = computeStats([10, NaN, 'oops', 30]);
  assert.equal(stats.count, 2);
  assert.equal(stats.median, 20);

  const empty = computeStats([]);
  assert.equal(empty.count, 0);
  assert.equal(empty.median, null);
  assert.equal(empty.iqr, null);
});

test('computeRollingBaseline only uses the most recent N sessions', () => {
  const samples = [
    sample('sess-1', 'Read', 1000, 100),
    sample('sess-2', 'Read', 2000, 200),
    sample('sess-3', 'Read', 3000, 900),
  ];

  const baseline = computeRollingBaseline(samples, { maxSessions: 2 });

  // Oldest session (sess-1, latency 100) should be dropped by the window.
  assert.equal(baseline.sessionCount, 2);
  assert.equal(baseline.count, 2);
  assert.equal(baseline.median, 550);
});

test('computeRollingBaseline can exclude a session and filter by tool', () => {
  const samples = [
    sample('sess-1', 'Read', 1000, 100),
    sample('sess-1', 'Bash', 1000, 999),
    sample('sess-2', 'Read', 2000, 300),
    sample('sess-current', 'Read', 3000, 50000),
  ];

  const baseline = computeRollingBaseline(samples, {
    toolName: 'Read',
    excludeSessionId: 'sess-current',
  });

  assert.equal(baseline.toolName, 'Read');
  assert.equal(baseline.sessionCount, 2);
  assert.equal(baseline.count, 2);
  assert.equal(baseline.median, 200);
});

test('computeRollingBaselinesByTool breaks baselines out per tool', () => {
  const samples = [
    sample('sess-1', 'Read', '2026-01-01T00:00:00.000Z', 100),
    sample('sess-1', 'Bash', '2026-01-01T00:00:00.000Z', 1000),
    sample('sess-2', 'Read', '2026-01-02T00:00:00.000Z', 200),
  ];

  const baselines = computeRollingBaselinesByTool(samples);

  assert.equal(baselines.get('Read').median, 150);
  assert.equal(baselines.get('Bash').median, 1000);
});

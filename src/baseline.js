'use strict';

/**
 * Linear-interpolation percentile over an already-sorted numeric array
 * (the same method numpy uses by default), so quartiles don't jump
 * discontinuously as new samples arrive.
 */
function percentile(sortedValues, p) {
  if (sortedValues.length === 0) return null;
  if (sortedValues.length === 1) return sortedValues[0];

  const rank = (p / 100) * (sortedValues.length - 1);
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  if (lower === upper) return sortedValues[lower];

  const weight = rank - lower;
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
}

/** Median / IQR summary of a set of latency values, in the values' own unit. */
function computeStats(values) {
  const nums = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v))
    .slice()
    .sort((a, b) => a - b);

  if (nums.length === 0) {
    return { count: 0, median: null, q1: null, q3: null, iqr: null };
  }

  const q1 = percentile(nums, 25);
  const q3 = percentile(nums, 75);
  return {
    count: nums.length,
    median: percentile(nums, 50),
    q1,
    q3,
    iqr: q3 - q1,
  };
}

/** Accepts both the epoch-ms timestamps LiveSampler emits and ISO strings from transcripts. */
function toEpochMs(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Date.parse(value);
  return NaN;
}

/**
 * Group samples by sessionId and order the groups by each session's
 * earliest sample, oldest first, so a rolling window can take "the last
 * N sessions" in chronological order.
 */
function groupSessionsByTime(samples) {
  const sessions = new Map();
  for (const sample of samples) {
    const sessionId = sample.sessionId ?? 'unknown';
    if (!sessions.has(sessionId)) sessions.set(sessionId, []);
    sessions.get(sessionId).push(sample);
  }

  const ordered = Array.from(sessions.entries()).map(([sessionId, items]) => {
    const startTimes = items.map((s) => toEpochMs(s.startTime)).filter((n) => !Number.isNaN(n));
    const firstStart = startTimes.length ? Math.min(...startTimes) : Infinity;
    return { sessionId, items, firstStart };
  });

  ordered.sort((a, b) => a.firstStart - b.firstStart);
  return ordered;
}

/**
 * Compute a personal baseline (median/IQR of latencyMs) over a rolling
 * window of the most recent sessions, so the baseline tracks how pace
 * actually shifts over time instead of being dragged down by very old
 * sessions. Options:
 *   - maxSessions: how many of the most recent sessions to include (default 20)
 *   - toolName: restrict to samples for one tool (default: all tools)
 *   - excludeSessionId: drop one session, typically the in-progress one
 */
function computeRollingBaseline(samples, options = {}) {
  const maxSessions = options.maxSessions ?? 20;
  const toolName = options.toolName ?? null;
  const excludeSessionId = options.excludeSessionId ?? null;

  const sessions = groupSessionsByTime(samples).filter(
    (session) => session.sessionId !== excludeSessionId
  );
  const recentSessions = sessions.slice(-maxSessions);

  const latencies = [];
  for (const session of recentSessions) {
    for (const sample of session.items) {
      if (toolName && sample.toolName !== toolName) continue;
      if (typeof sample.latencyMs === 'number') latencies.push(sample.latencyMs);
    }
  }

  return {
    ...computeStats(latencies),
    sessionCount: recentSessions.length,
    toolName,
  };
}

/** Same as computeRollingBaseline, but broken out per distinct toolName seen in the samples. */
function computeRollingBaselinesByTool(samples, options = {}) {
  const toolNames = new Set(samples.map((s) => s.toolName).filter(Boolean));
  const baselines = new Map();
  for (const toolName of toolNames) {
    baselines.set(toolName, computeRollingBaseline(samples, { ...options, toolName }));
  }
  return baselines;
}

module.exports = {
  percentile,
  computeStats,
  groupSessionsByTime,
  computeRollingBaseline,
  computeRollingBaselinesByTool,
};

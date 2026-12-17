'use strict';

const { parseHookEvent } = require('./hookEvent');
const { SessionStateStore } = require('./sessionState');
const { SampleStore } = require('./sampleStore');
const { StatusLineCache } = require('./statusLineCache');
const { computeRollingBaseline } = require('./baseline');
const { renderRacetrackFrame } = require('./racetrack');

const DEFAULT_FRAME = renderRacetrackFrame({}, {});

/**
 * Handles one PreToolUse/PostToolUse hook invocation. PreToolUse just
 * records a start time. PostToolUse pairs it with that start, appends the
 * finished sample to the durable sample store, recomputes the personal
 * baseline against the session's own history (excluding the in-progress
 * session), and re-renders + caches the racetrack frame so the next
 * status-line refresh has an up-to-date view without recomputing anything.
 *
 * Returns null for PreToolUse or an unmatched PostToolUse; otherwise
 * { sample, baseline, frame }.
 */
function handleToolUseEvent(rawEvent, options = {}) {
  const sessionStateStore = options.sessionStateStore ?? new SessionStateStore();
  const sampleStore = options.sampleStore ?? new SampleStore();
  const statusLineCache = options.statusLineCache ?? new StatusLineCache();
  const clock = options.clock ?? Date.now;

  const event = parseHookEvent(rawEvent);

  if (event.hookEvent === 'PreToolUse') {
    sessionStateStore.recordStart(event.sessionId, event.toolName, clock());
    return null;
  }

  const isError = Boolean(event.toolResponse && event.toolResponse.is_error);
  const result = sessionStateStore.recordEnd(event.sessionId, event.toolName, clock(), isError);
  if (!result) return null;

  const { sample, snapshot } = result;
  sampleStore.appendSamples([sample]);

  const baseline = computeRollingBaseline(sampleStore.loadSamples(), {
    maxSessions: options.maxSessions,
    excludeSessionId: event.sessionId,
  });
  const frame = renderRacetrackFrame(snapshot, baseline, { width: options.width });
  statusLineCache.write(event.sessionId, frame);

  return { sample, baseline, frame };
}

/** Reads the most recently cached frame for a session, or a start-line default if none yet. */
function readStatusLineFrame(sessionId, options = {}) {
  const statusLineCache = options.statusLineCache ?? new StatusLineCache();
  const fallback = options.fallback ?? DEFAULT_FRAME;
  return statusLineCache.read(sessionId) ?? fallback;
}

module.exports = { handleToolUseEvent, readStatusLineFrame, DEFAULT_FRAME };

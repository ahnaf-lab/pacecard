'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pacecardHome } = require('./paths');

function defaultStateDir() {
  return path.join(pacecardHome(), 'sessions');
}

function emptyState() {
  return { sessionStartTime: null, count: 0, sumLatencyMs: 0, pending: {} };
}

/**
 * Persists the in-progress session's running tool-call stats, plus a FIFO
 * queue of pending PreToolUse start times per tool, to one JSON file per
 * session. The host agent fires each hook event as its own process, so this
 * plays the role LiveSampler's in-memory Map plays within a single
 * process: matching a PostToolUse with its oldest pending same-tool
 * PreToolUse across separate invocations.
 */
class SessionStateStore {
  constructor(dir = defaultStateDir()) {
    this._dir = dir;
  }

  _filePath(sessionId) {
    return path.join(this._dir, `${sessionId}.json`);
  }

  load(sessionId) {
    try {
      const text = fs.readFileSync(this._filePath(sessionId), 'utf8');
      return { ...emptyState(), ...JSON.parse(text) };
    } catch (err) {
      if (err.code === 'ENOENT') return emptyState();
      throw err;
    }
  }

  save(sessionId, state) {
    fs.mkdirSync(this._dir, { recursive: true });
    fs.writeFileSync(this._filePath(sessionId), JSON.stringify(state), 'utf8');
  }

  /** Records a PreToolUse start time, queued per tool to keep overlapping calls FIFO. */
  recordStart(sessionId, toolName, startTime) {
    const state = this.load(sessionId);
    if (state.sessionStartTime === null) state.sessionStartTime = startTime;
    if (!state.pending[toolName]) state.pending[toolName] = [];
    state.pending[toolName].push(startTime);
    this.save(sessionId, state);
  }

  /**
   * Records a PostToolUse end time, pairing it with the oldest pending
   * start for that tool. Returns the completed sample plus a snapshot of
   * the session's running pace so far, or null if there was no matching
   * PreToolUse to pair it with.
   */
  recordEnd(sessionId, toolName, endTime, isError) {
    const state = this.load(sessionId);
    const queue = state.pending[toolName];
    if (!queue || queue.length === 0) return null;

    const startTime = queue.shift();
    if (queue.length === 0) delete state.pending[toolName];

    const latencyMs = endTime - startTime;
    state.count += 1;
    state.sumLatencyMs += latencyMs;
    if (state.sessionStartTime === null) state.sessionStartTime = startTime;
    this.save(sessionId, state);

    return {
      sample: {
        sessionId,
        toolName,
        startTime,
        endTime,
        latencyMs,
        isError: Boolean(isError),
      },
      snapshot: {
        elapsedMs: endTime - state.sessionStartTime,
        avgLatencyMs: state.sumLatencyMs / state.count,
      },
    };
  }

  reset(sessionId) {
    try {
      fs.unlinkSync(this._filePath(sessionId));
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
}

module.exports = { SessionStateStore, defaultStateDir };

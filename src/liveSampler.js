'use strict';

const { parseHookEvent } = require('./hookEvent');

/**
 * Correlates live PreToolUse / PostToolUse hook events into latency
 * samples as they stream in during the current session. Claude Code hook
 * payloads don't carry a per-call id, so calls are matched FIFO within
 * each (sessionId, toolName) pair: the oldest unmatched PreToolUse for a
 * given tool is paired with the next PostToolUse for that same tool. This
 * holds for sequential tool use and for repeated calls to the same tool,
 * which covers the common case.
 */
class LiveSampler {
  constructor(clock = Date.now) {
    this._clock = clock;
    this._pending = new Map();
  }

  static _key(sessionId, toolName) {
    return `${sessionId}::${toolName}`;
  }

  /**
   * Ingest one raw hook event (string or object). Returns a completed
   * latency sample on PostToolUse if a matching PreToolUse was recorded,
   * otherwise null.
   */
  ingest(rawEvent) {
    const event = parseHookEvent(rawEvent);
    return event.hookEvent === 'PreToolUse'
      ? this._recordStart(event)
      : this._recordEnd(event);
  }

  _recordStart(event) {
    const key = LiveSampler._key(event.sessionId, event.toolName);
    const queue = this._pending.get(key) || [];
    queue.push({ startTime: this._clock() });
    this._pending.set(key, queue);
    return null;
  }

  _recordEnd(event) {
    const key = LiveSampler._key(event.sessionId, event.toolName);
    const queue = this._pending.get(key);
    if (!queue || queue.length === 0) return null;

    const { startTime } = queue.shift();
    if (queue.length === 0) this._pending.delete(key);

    const endTime = this._clock();
    return {
      sessionId: event.sessionId,
      toolName: event.toolName,
      startTime,
      endTime,
      latencyMs: endTime - startTime,
      isError: Boolean(event.toolResponse && event.toolResponse.is_error),
    };
  }

  /** Number of PreToolUse events still awaiting a matching PostToolUse. */
  get pendingCount() {
    let total = 0;
    for (const queue of this._pending.values()) total += queue.length;
    return total;
  }
}

module.exports = { LiveSampler };

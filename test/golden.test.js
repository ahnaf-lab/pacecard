'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { SessionStateStore } = require('../src/sessionState');
const { SampleStore } = require('../src/sampleStore');
const { StatusLineCache } = require('../src/statusLineCache');
const { handleToolUseEvent } = require('../src/statusLineHook');

/**
 * A fixed, hand-timed sequence of hook events: one historical session
 * ("sess-hist-1") that establishes a 100/200/300/400ms Bash baseline
 * (median 250ms), followed by a live session ("sess-live") that runs a
 * Bash call, a Read call, and a slow Bash call. Every timestamp is
 * explicit, so the resulting racetrack frames are fully determined —
 * these are the "golden" frames this file pins byte-for-byte.
 */
const FIXED_EVENTS = [
  { t: 0, sessionId: 'sess-hist-1', hookEvent: 'PreToolUse', toolName: 'Bash' },
  { t: 100, sessionId: 'sess-hist-1', hookEvent: 'PostToolUse', toolName: 'Bash' },
  { t: 100, sessionId: 'sess-hist-1', hookEvent: 'PreToolUse', toolName: 'Bash' },
  { t: 300, sessionId: 'sess-hist-1', hookEvent: 'PostToolUse', toolName: 'Bash' },
  { t: 300, sessionId: 'sess-hist-1', hookEvent: 'PreToolUse', toolName: 'Bash' },
  { t: 600, sessionId: 'sess-hist-1', hookEvent: 'PostToolUse', toolName: 'Bash' },
  { t: 600, sessionId: 'sess-hist-1', hookEvent: 'PreToolUse', toolName: 'Bash' },
  { t: 1000, sessionId: 'sess-hist-1', hookEvent: 'PostToolUse', toolName: 'Bash' },

  { t: 1000, sessionId: 'sess-live', hookEvent: 'PreToolUse', toolName: 'Bash' },
  { t: 1120, sessionId: 'sess-live', hookEvent: 'PostToolUse', toolName: 'Bash' },
  { t: 1130, sessionId: 'sess-live', hookEvent: 'PreToolUse', toolName: 'Read' },
  { t: 1200, sessionId: 'sess-live', hookEvent: 'PostToolUse', toolName: 'Read' },
  { t: 1200, sessionId: 'sess-live', hookEvent: 'PreToolUse', toolName: 'Bash' },
  { t: 1900, sessionId: 'sess-live', hookEvent: 'PostToolUse', toolName: 'Bash' },
];

// Golden frames captured after each of sess-live's three completed tool
// calls, in order. Pinned exactly, including whitespace.
const GOLDEN_FRAMES = [
  'you  ----------C|\npast -----B-----|\nahead of your typical pace',
  'you  ----------C|\npast ----B------|\nahead of your typical pace',
  'you  --------C--|\npast ----------B|\nbehind your typical pace',
];

function freshStores() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pacecard-golden-'));
  return {
    sessionStateStore: new SessionStateStore(path.join(base, 'sessions')),
    sampleStore: new SampleStore(path.join(base, 'samples.jsonl')),
    statusLineCache: new StatusLineCache(path.join(base, 'statusline')),
  };
}

/** Replays FIXED_EVENTS through handleToolUseEvent against a fresh clock/store, width 11. */
function replay() {
  const stores = freshStores();
  let now = 0;
  const clock = () => now;
  const frames = [];

  for (const event of FIXED_EVENTS) {
    now = event.t;
    const result = handleToolUseEvent(
      { session_id: event.sessionId, hook_event_name: event.hookEvent, tool_name: event.toolName },
      { ...stores, clock, width: 11 }
    );
    if (result && event.sessionId === 'sess-live') frames.push(result.frame);
  }

  return frames;
}

test('a fixed event sequence produces the exact pinned racetrack frames', () => {
  const frames = replay();
  assert.equal(frames.length, GOLDEN_FRAMES.length);
  for (let i = 0; i < GOLDEN_FRAMES.length; i += 1) {
    assert.equal(Buffer.byteLength(frames[i]), Buffer.byteLength(GOLDEN_FRAMES[i]));
    assert.equal(frames[i], GOLDEN_FRAMES[i]);
  }
});

test('replaying the same fixed event sequence twice is fully deterministic', () => {
  const first = replay();
  const second = replay();
  assert.deepEqual(first, second);
});

test('the historical baseline behind the golden frames is median 250ms over 4 samples', () => {
  const stores = freshStores();
  let now = 0;
  const clock = () => now;

  for (const event of FIXED_EVENTS.filter((e) => e.sessionId === 'sess-hist-1')) {
    now = event.t;
    handleToolUseEvent(
      { session_id: event.sessionId, hook_event_name: event.hookEvent, tool_name: event.toolName },
      { ...stores, clock }
    );
  }

  const samples = stores.sampleStore.loadSamples();
  assert.deepEqual(
    samples.map((s) => s.latencyMs),
    [100, 200, 300, 400]
  );
});

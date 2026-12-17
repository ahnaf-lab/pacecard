'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { SessionStateStore } = require('../src/sessionState');
const { SampleStore } = require('../src/sampleStore');
const { StatusLineCache } = require('../src/statusLineCache');
const { handleToolUseEvent, readStatusLineFrame, DEFAULT_FRAME } = require('../src/statusLineHook');

function fakeClock(start = 0) {
  let now = start;
  const clock = () => now;
  clock.advance = (ms) => {
    now += ms;
  };
  return clock;
}

function makeStores() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pacecard-hook-'));
  return {
    sessionStateStore: new SessionStateStore(path.join(base, 'sessions')),
    sampleStore: new SampleStore(path.join(base, 'samples.jsonl')),
    statusLineCache: new StatusLineCache(path.join(base, 'statusline')),
  };
}

test('readStatusLineFrame falls back to the default frame before any tool call', () => {
  const { statusLineCache } = makeStores();
  assert.equal(readStatusLineFrame('sess-1', { statusLineCache }), DEFAULT_FRAME);
});

test('PreToolUse records a start but produces no sample or cached frame', () => {
  const stores = makeStores();
  const clock = fakeClock(1000);

  const result = handleToolUseEvent(
    { session_id: 'sess-1', hook_event_name: 'PreToolUse', tool_name: 'Read' },
    { ...stores, clock }
  );

  assert.equal(result, null);
  assert.equal(stores.statusLineCache.read('sess-1'), null);
});

test('a completed PostToolUse appends a sample and caches a fresh racetrack frame', () => {
  const stores = makeStores();
  const clock = fakeClock(1000);

  handleToolUseEvent(
    { session_id: 'sess-1', hook_event_name: 'PreToolUse', tool_name: 'Read' },
    { ...stores, clock }
  );
  clock.advance(150);
  const result = handleToolUseEvent(
    { session_id: 'sess-1', hook_event_name: 'PostToolUse', tool_name: 'Read', tool_response: { is_error: false } },
    { ...stores, clock }
  );

  assert.equal(result.sample.toolName, 'Read');
  assert.equal(result.sample.latencyMs, 150);

  const loaded = stores.sampleStore.loadSamples();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].latencyMs, 150);

  const cached = stores.statusLineCache.read('sess-1');
  assert.equal(cached, result.frame);
  assert.ok(cached.includes('you'));
  assert.ok(cached.includes('past'));
});

test('readStatusLineFrame reflects the frame cached by the most recent tool-call event', () => {
  const stores = makeStores();
  const clock = fakeClock(0);

  handleToolUseEvent(
    { session_id: 'sess-1', hook_event_name: 'PreToolUse', tool_name: 'Bash' },
    { ...stores, clock }
  );
  clock.advance(80);
  handleToolUseEvent(
    { session_id: 'sess-1', hook_event_name: 'PostToolUse', tool_name: 'Bash' },
    { ...stores, clock }
  );

  const frame = readStatusLineFrame('sess-1', { statusLineCache: stores.statusLineCache });
  assert.notEqual(frame, DEFAULT_FRAME);
  assert.equal(frame.split('\n').length, 3);
});

test('the baseline used for a session excludes that session’s own in-progress samples', () => {
  const stores = makeStores();
  const clock = fakeClock(0);

  // Prior, separate session establishes a slower historical baseline.
  stores.sampleStore.appendSamples([
    { sessionId: 'sess-old', toolName: 'Bash', startTime: 0, endTime: 500, latencyMs: 500 },
  ]);

  handleToolUseEvent(
    { session_id: 'sess-new', hook_event_name: 'PreToolUse', tool_name: 'Bash' },
    { ...stores, clock }
  );
  clock.advance(50);
  const result = handleToolUseEvent(
    { session_id: 'sess-new', hook_event_name: 'PostToolUse', tool_name: 'Bash' },
    { ...stores, clock }
  );

  // Baseline should reflect only sess-old's 500ms samples, not sess-new's own 50ms call.
  assert.equal(result.baseline.median, 500);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { SessionStateStore } = require('../src/sessionState');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pacecard-session-'));
}

test('recordEnd returns null with no matching recordStart', () => {
  const store = new SessionStateStore(tempDir());
  assert.equal(store.recordEnd('sess-1', 'Read', 1000, false), null);
});

test('recordStart then recordEnd pairs FIFO and reports a running snapshot', () => {
  const store = new SessionStateStore(tempDir());

  store.recordStart('sess-1', 'Read', 1000);
  const result = store.recordEnd('sess-1', 'Read', 1120, false);

  assert.equal(result.sample.toolName, 'Read');
  assert.equal(result.sample.latencyMs, 120);
  assert.equal(result.sample.isError, false);
  assert.equal(result.snapshot.elapsedMs, 120);
  assert.equal(result.snapshot.avgLatencyMs, 120);
});

test('state persists across separate store instances pointed at the same directory', () => {
  const dir = tempDir();
  const writer = new SessionStateStore(dir);
  writer.recordStart('sess-1', 'Bash', 0);

  const reader = new SessionStateStore(dir);
  const result = reader.recordEnd('sess-1', 'Bash', 50, false);

  assert.ok(result);
  assert.equal(result.sample.latencyMs, 50);
});

test('averages across multiple completed calls in the same session', () => {
  const store = new SessionStateStore(tempDir());

  store.recordStart('sess-1', 'Bash', 0);
  store.recordEnd('sess-1', 'Bash', 100, false); // latency 100
  store.recordStart('sess-1', 'Bash', 100);
  const second = store.recordEnd('sess-1', 'Bash', 400, false); // latency 300

  assert.equal(second.snapshot.elapsedMs, 400);
  assert.equal(second.snapshot.avgLatencyMs, 200); // (100 + 300) / 2
});

test('overlapping calls to the same tool are matched oldest-start-first', () => {
  const store = new SessionStateStore(tempDir());

  store.recordStart('sess-1', 'Bash', 0);
  store.recordStart('sess-1', 'Bash', 10);
  const first = store.recordEnd('sess-1', 'Bash', 20, false);
  const second = store.recordEnd('sess-1', 'Bash', 30, false);

  assert.equal(first.sample.latencyMs, 20); // paired with start=0
  assert.equal(second.sample.latencyMs, 20); // paired with start=10
});

test('reset clears persisted state for a session', () => {
  const dir = tempDir();
  const store = new SessionStateStore(dir);
  store.recordStart('sess-1', 'Read', 0);

  store.reset('sess-1');

  assert.equal(store.recordEnd('sess-1', 'Read', 100, false), null);
});

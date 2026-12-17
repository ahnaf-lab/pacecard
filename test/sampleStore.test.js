'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { SampleStore } = require('../src/sampleStore');

function tempStorePath() {
  return path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'pacecard-test-')),
    'nested',
    'samples.jsonl'
  );
}

test('loadSamples returns an empty array when the file does not exist yet', () => {
  const store = new SampleStore(tempStorePath());
  assert.deepEqual(store.loadSamples(), []);
});

test('appendSamples persists samples and creates missing parent directories', () => {
  const filePath = tempStorePath();
  const store = new SampleStore(filePath);

  store.appendSamples([{ sessionId: 'a', toolName: 'Read', latencyMs: 10 }]);
  assert.equal(fs.existsSync(filePath), true);

  const loaded = store.loadSamples();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].toolName, 'Read');
});

test('appendSamples called multiple times accumulates across sessions', () => {
  const store = new SampleStore(tempStorePath());

  store.appendSamples([{ sessionId: 'sess-1', toolName: 'Read', latencyMs: 10 }]);
  store.appendSamples([
    { sessionId: 'sess-2', toolName: 'Bash', latencyMs: 20 },
    { sessionId: 'sess-2', toolName: 'Bash', latencyMs: 30 },
  ]);

  const loaded = store.loadSamples();
  assert.equal(loaded.length, 3);
  assert.equal(loaded[2].latencyMs, 30);
});

test('loadSamples skips malformed lines instead of throwing', () => {
  const filePath = tempStorePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(
    filePath,
    [JSON.stringify({ sessionId: 'a', latencyMs: 1 }), '{not valid json', ''].join('\n'),
    'utf8'
  );

  const loaded = new SampleStore(filePath).loadSamples();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].sessionId, 'a');
});

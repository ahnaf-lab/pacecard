'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { LiveSampler } = require('../src/liveSampler');

function fakeClock(start = 0) {
  let now = start;
  const clock = () => now;
  clock.advance = (ms) => {
    now += ms;
  };
  return clock;
}

test('pairs a PreToolUse with its PostToolUse using a fake clock', () => {
  const clock = fakeClock(1000);
  const sampler = new LiveSampler(clock);

  const preResult = sampler.ingest({
    session_id: 'sess-1',
    hook_event_name: 'PreToolUse',
    tool_name: 'Read',
  });
  clock.advance(120);
  const sample = sampler.ingest({
    session_id: 'sess-1',
    hook_event_name: 'PostToolUse',
    tool_name: 'Read',
  });

  assert.equal(preResult, null);
  assert.equal(sample.toolName, 'Read');
  assert.equal(sample.latencyMs, 120);
  assert.equal(sampler.pendingCount, 0);
});

test('matches same-tool overlapping calls in FIFO order', () => {
  const clock = fakeClock(0);
  const sampler = new LiveSampler(clock);
  const event = (hookEvent) => ({
    session_id: 'sess-1',
    hook_event_name: hookEvent,
    tool_name: 'Bash',
  });

  sampler.ingest(event('PreToolUse')); // start=0
  clock.advance(10);
  sampler.ingest(event('PreToolUse')); // start=10
  assert.equal(sampler.pendingCount, 2);

  clock.advance(10); // now=20
  const first = sampler.ingest(event('PostToolUse'));
  clock.advance(10); // now=30
  const second = sampler.ingest(event('PostToolUse'));

  assert.equal(first.latencyMs, 20);
  assert.equal(second.latencyMs, 20);
  assert.equal(sampler.pendingCount, 0);
});

test('returns null for a PostToolUse with no matching PreToolUse', () => {
  const sampler = new LiveSampler(fakeClock(0));

  const result = sampler.ingest({
    session_id: 'sess-1',
    hook_event_name: 'PostToolUse',
    tool_name: 'Write',
  });

  assert.equal(result, null);
  assert.equal(sampler.pendingCount, 0);
});

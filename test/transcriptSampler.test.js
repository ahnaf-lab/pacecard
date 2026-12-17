'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractSamplesFromTranscript } = require('../src/transcriptSampler');

function assistantToolUse(id, name, timestamp) {
  return JSON.stringify({
    type: 'assistant',
    timestamp,
    message: { content: [{ type: 'tool_use', id, name, input: {} }] },
  });
}

function userToolResult(id, timestamp, isError = false) {
  return JSON.stringify({
    type: 'user',
    timestamp,
    message: {
      content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: 'ok' }],
    },
  });
}

test('pairs a tool_use with its tool_result and computes latency', () => {
  const transcript = [
    assistantToolUse('t1', 'Read', '2026-01-01T00:00:00.000Z'),
    userToolResult('t1', '2026-01-01T00:00:00.250Z'),
  ].join('\n');

  const samples = extractSamplesFromTranscript(transcript, { sessionId: 'sess-a' });

  assert.equal(samples.length, 1);
  assert.equal(samples[0].toolName, 'Read');
  assert.equal(samples[0].sessionId, 'sess-a');
  assert.equal(samples[0].latencyMs, 250);
});

test('orders multiple interleaved tool calls by start time', () => {
  const transcript = [
    assistantToolUse('t1', 'Read', '2026-01-01T00:00:01.000Z'),
    assistantToolUse('t2', 'Bash', '2026-01-01T00:00:02.000Z'),
    userToolResult('t2', '2026-01-01T00:00:02.500Z'),
    userToolResult('t1', '2026-01-01T00:00:03.000Z'),
  ].join('\n');

  const samples = extractSamplesFromTranscript(transcript);

  assert.equal(samples.length, 2);
  assert.equal(samples[0].toolUseId, 't1');
  assert.equal(samples[0].latencyMs, 2000);
  assert.equal(samples[1].toolUseId, 't2');
  assert.equal(samples[1].latencyMs, 500);
});

test('ignores unmatched tool_use blocks and malformed lines', () => {
  const transcript = [
    assistantToolUse('orphan', 'Grep', '2026-01-01T00:00:00.000Z'),
    '{this is not valid json',
    '',
  ].join('\n');

  const samples = extractSamplesFromTranscript(transcript);

  assert.equal(samples.length, 0);
});

test('marks samples from error tool_results', () => {
  const transcript = [
    assistantToolUse('t1', 'Bash', '2026-01-01T00:00:00.000Z'),
    userToolResult('t1', '2026-01-01T00:00:00.100Z', true),
  ].join('\n');

  const samples = extractSamplesFromTranscript(transcript);

  assert.equal(samples.length, 1);
  assert.equal(samples[0].isError, true);
});

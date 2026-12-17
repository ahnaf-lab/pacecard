'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseHookEvent, HookEventError } = require('../src/hookEvent');

test('parses a valid PreToolUse payload', () => {
  const event = parseHookEvent({
    session_id: 'sess-1',
    hook_event_name: 'PreToolUse',
    tool_name: 'Read',
    tool_input: { file_path: '/tmp/a.txt' },
    cwd: '/tmp',
  });

  assert.equal(event.sessionId, 'sess-1');
  assert.equal(event.hookEvent, 'PreToolUse');
  assert.equal(event.toolName, 'Read');
  assert.deepEqual(event.toolInput, { file_path: '/tmp/a.txt' });
});

test('parses a valid PostToolUse payload given as a JSON string', () => {
  const raw = JSON.stringify({
    session_id: 'sess-1',
    hook_event_name: 'PostToolUse',
    tool_name: 'Read',
    tool_response: { is_error: false },
  });

  const event = parseHookEvent(raw);

  assert.equal(event.hookEvent, 'PostToolUse');
  assert.deepEqual(event.toolResponse, { is_error: false });
});

test('rejects an unsupported hook_event_name', () => {
  assert.throws(
    () =>
      parseHookEvent({
        session_id: 'sess-1',
        hook_event_name: 'Notification',
        tool_name: 'Read',
      }),
    HookEventError,
  );
});

test('rejects a payload missing session_id', () => {
  assert.throws(
    () =>
      parseHookEvent({
        hook_event_name: 'PreToolUse',
        tool_name: 'Read',
      }),
    HookEventError,
  );
});

test('rejects malformed JSON strings', () => {
  assert.throws(() => parseHookEvent('{not json'), HookEventError);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TOOL_EVENT_BIN = path.join(__dirname, '..', 'bin', 'pacecard-tool-event.js');
const STATUSLINE_BIN = path.join(__dirname, '..', 'bin', 'pacecard-statusline.js');

function run(bin, input, env) {
  return execFileSync(process.execPath, [bin], {
    input,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

function tempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pacecard-cli-'));
}

test('statusline command prints a start-line default before any tool call', () => {
  const env = { PACECARD_HOME: tempHome() };
  const output = run(STATUSLINE_BIN, JSON.stringify({ session_id: 'sess-cli-1' }), env);

  assert.ok(output.includes('you'));
  assert.ok(output.includes('past'));
});

test('a PreToolUse/PostToolUse pair updates what the statusline command prints next', () => {
  const env = { PACECARD_HOME: tempHome() };

  run(
    TOOL_EVENT_BIN,
    JSON.stringify({ session_id: 'sess-cli-2', hook_event_name: 'PreToolUse', tool_name: 'Read' }),
    env
  );
  run(
    TOOL_EVENT_BIN,
    JSON.stringify({
      session_id: 'sess-cli-2',
      hook_event_name: 'PostToolUse',
      tool_name: 'Read',
      tool_response: { is_error: false },
    }),
    env
  );

  const output = run(STATUSLINE_BIN, JSON.stringify({ session_id: 'sess-cli-2' }), env);
  const lines = output.trim().split('\n');

  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('you'));
  assert.ok(lines[1].startsWith('past'));
});

test('statusline command handles a missing session id without throwing', () => {
  const env = { PACECARD_HOME: tempHome() };
  const output = run(STATUSLINE_BIN, JSON.stringify({}), env);

  assert.equal(output.trim(), 'pacecard: no active session');
});

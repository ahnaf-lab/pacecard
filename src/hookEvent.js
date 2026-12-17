'use strict';

const VALID_HOOK_EVENTS = new Set(['PreToolUse', 'PostToolUse']);

class HookEventError extends Error {}

/**
 * Normalize a raw coding-agent hook payload (as delivered on stdin for
 * PreToolUse / PostToolUse hooks) into a plain object with consistent
 * field names. Accepts either a JSON string or an already-parsed object.
 */
function parseHookEvent(raw) {
  let payload = raw;
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw);
    } catch (err) {
      throw new HookEventError(`invalid hook event JSON: ${err.message}`);
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new HookEventError('hook event must be a JSON object');
  }

  const sessionId = payload.session_id;
  const hookEvent = payload.hook_event_name;
  const toolName = payload.tool_name;

  if (typeof sessionId !== 'string' || sessionId.length === 0) {
    throw new HookEventError('hook event missing session_id');
  }
  if (!VALID_HOOK_EVENTS.has(hookEvent)) {
    throw new HookEventError(`unsupported hook_event_name: ${hookEvent}`);
  }
  if (typeof toolName !== 'string' || toolName.length === 0) {
    throw new HookEventError('hook event missing tool_name');
  }

  return {
    sessionId,
    hookEvent,
    toolName,
    toolInput: payload.tool_input ?? null,
    toolResponse: payload.tool_response ?? null,
    cwd: typeof payload.cwd === 'string' ? payload.cwd : null,
    transcriptPath: typeof payload.transcript_path === 'string' ? payload.transcript_path : null,
  };
}

module.exports = { parseHookEvent, HookEventError, VALID_HOOK_EVENTS };

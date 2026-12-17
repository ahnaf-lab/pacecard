'use strict';

/**
 * Parse a single line of a coding-session transcript (JSONL). Returns null
 * for blank or malformed lines instead of throwing, since transcripts are
 * append-only logs that may contain a trailing partial line.
 */
function parseTranscriptLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

/**
 * Find tool_use blocks inside an assistant transcript entry. Each tool_use
 * carries the id later echoed back by the matching tool_result, plus the
 * entry's own timestamp, which marks when the tool call was issued.
 */
function extractToolUseStarts(entry) {
  const starts = [];
  if (!entry || entry.type !== 'assistant') return starts;
  const content = entry.message && entry.message.content;
  if (!Array.isArray(content)) return starts;

  for (const block of content) {
    if (block && block.type === 'tool_use' && block.id && block.name) {
      starts.push({
        toolUseId: block.id,
        toolName: block.name,
        timestamp: entry.timestamp,
      });
    }
  }
  return starts;
}

/**
 * Find tool_result blocks inside a user transcript entry. The host agent logs
 * tool results as "user" role entries referencing the originating tool_use
 * id, with a timestamp marking when the tool call completed.
 */
function extractToolResults(entry) {
  const results = [];
  if (!entry || entry.type !== 'user') return results;
  const content = entry.message && entry.message.content;
  if (!Array.isArray(content)) return results;

  for (const block of content) {
    if (block && block.type === 'tool_result' && block.tool_use_id) {
      results.push({
        toolUseId: block.tool_use_id,
        timestamp: entry.timestamp,
        isError: Boolean(block.is_error),
      });
    }
  }
  return results;
}

/**
 * Walk a full transcript (JSONL text) and pair each tool_use with its
 * matching tool_result by id, producing timestamped latency samples
 * sorted by call start time.
 */
function extractSamplesFromTranscript(text, options = {}) {
  const sessionId = options.sessionId ?? null;
  const pending = new Map();
  const samples = [];

  for (const line of text.split('\n')) {
    const entry = parseTranscriptLine(line);
    if (!entry) continue;

    for (const start of extractToolUseStarts(entry)) {
      pending.set(start.toolUseId, start);
    }

    for (const result of extractToolResults(entry)) {
      const start = pending.get(result.toolUseId);
      if (!start) continue;
      pending.delete(result.toolUseId);

      const startMs = Date.parse(start.timestamp);
      const endMs = Date.parse(result.timestamp);
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) continue;

      samples.push({
        sessionId,
        toolUseId: start.toolUseId,
        toolName: start.toolName,
        startTime: start.timestamp,
        endTime: result.timestamp,
        latencyMs: endMs - startMs,
        isError: result.isError,
      });
    }
  }

  samples.sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  return samples;
}

module.exports = {
  parseTranscriptLine,
  extractToolUseStarts,
  extractToolResults,
  extractSamplesFromTranscript,
};

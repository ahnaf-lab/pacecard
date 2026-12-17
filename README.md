# pacecard

A Claude Code plugin that benchmarks each session's tool-call latency and
turnaround against your own historical baseline, rendering a live
photo-finish racetrack in the status line showing whether you're ahead of
or behind your typical pace. It stores per-session timing locally and
never phones home.

This milestone adds the latency sampler: the layer that turns raw Claude
Code hook events and transcript logs into timestamped tool-call latency
samples. Two sources are supported:

- **Live hook events** (`src/liveSampler.js`, `src/hookEvent.js`) — normalizes
  `PreToolUse` / `PostToolUse` hook payloads delivered on stdin during the
  current session, and pairs them into `{ toolName, startTime, endTime,
  latencyMs }` samples using the process clock.
- **Historical transcripts** (`src/transcriptSampler.js`) — parses a saved
  Claude Code transcript (JSONL) and pairs each `tool_use` block with its
  matching `tool_result` by id to reconstruct latency samples with real
  timestamps, for building the historical baseline.

## Install

```
npm install
```

No runtime dependencies are required — everything is built on the Node.js
standard library.

## Usage

```js
const {
  parseHookEvent,
  LiveSampler,
  extractSamplesFromTranscript,
} = require('./src/index.js');

// Live sampling from hook events during the current session.
const sampler = new LiveSampler();
sampler.ingest(preToolUseJson); // returns null, records a start time
const sample = sampler.ingest(postToolUseJson); // returns a latency sample
// sample => { sessionId, toolName, startTime, endTime, latencyMs, isError }

// Backfilling a baseline from a saved transcript file.
const fs = require('node:fs');
const transcriptText = fs.readFileSync('transcript.jsonl', 'utf8');
const samples = extractSamplesFromTranscript(transcriptText, {
  sessionId: 'sess-123',
});
```

Run the test suite with:

```
npm test
```

## Status

This project is being built autonomously, one milestone at a time, and
every change is gated on its test suite passing before it is kept.

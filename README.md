# pacecard

A Claude Code plugin that benchmarks each session's tool-call latency and
turnaround against your own historical baseline, rendering a live
photo-finish racetrack in the status line showing whether you're ahead of
or behind your typical pace. It stores per-session timing locally and
never phones home.

The latency sampler turns raw Claude Code hook events and transcript logs
into timestamped tool-call latency samples. Two sources are supported:

- **Live hook events** (`src/liveSampler.js`, `src/hookEvent.js`) — normalizes
  `PreToolUse` / `PostToolUse` hook payloads delivered on stdin during the
  current session, and pairs them into `{ toolName, startTime, endTime,
  latencyMs }` samples using the process clock.
- **Historical transcripts** (`src/transcriptSampler.js`) — parses a saved
  Claude Code transcript (JSONL) and pairs each `tool_use` block with its
  matching `tool_result` by id to reconstruct latency samples with real
  timestamps, for building the historical baseline.

This milestone adds the personal baseline: the layer that turns a pile of
past samples into "is this session fast or slow for me."

- **Local sample store** (`src/sampleStore.js`) — appends samples to a
  JSONL file under `~/.pacecard/samples.jsonl` (configurable), so sessions
  accumulate history across runs. Nothing is ever sent anywhere; this is
  the only storage pacecard touches.
- **Rolling baseline** (`src/baseline.js`) — computes median and
  interquartile range (IQR) of latency, either overall or per tool, over a
  rolling window of the most recent sessions (default: last 20). Using a
  window instead of the full lifetime history means the baseline tracks
  how your pace actually shifts over time instead of being dragged down by
  very old sessions.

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

Persisting samples and computing a rolling personal baseline from them:

```js
const { SampleStore, computeRollingBaseline } = require('./src/index.js');

const store = new SampleStore(); // defaults to ~/.pacecard/samples.jsonl
store.appendSamples(samples);

const history = store.loadSamples();
const baseline = computeRollingBaseline(history, {
  maxSessions: 20,
  excludeSessionId: 'sess-123', // leave the in-progress session out of its own baseline
});
// baseline => { count, median, q1, q3, iqr, sessionCount, toolName: null }
```

Run the test suite with:

```
npm test
```

## Status

This project is being built autonomously, one milestone at a time, and
every change is gated on its test suite passing before it is kept.

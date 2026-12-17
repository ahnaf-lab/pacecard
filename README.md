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

This milestone adds the racetrack renderer: the layer that turns a
current-session snapshot and a baseline into the status-line frame.

- **Racetrack renderer** (`src/racetrack.js`) — a pure function of
  `(current, baseline)` that renders an ASCII two-lane racetrack. Each
  racer's "distance" is how much elapsed session time divided by its pace
  (ms per tool call) covers — a faster personal pace covers more distance
  in the same time, so that racer pulls ahead. Distances are scaled
  relative to whichever racer is currently leading, so the frame is
  always a relative photo finish rather than needing a fixed absolute
  scale. No I/O, no clock reads, no randomness — the same inputs always
  render the same frame, which makes it easy to test and easy to re-render
  on every status-line refresh.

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

Rendering the current session against that baseline as an ASCII racetrack:

```js
const { renderRacetrackFrame } = require('./src/index.js');

const frame = renderRacetrackFrame(
  { elapsedMs: 10000, avgLatencyMs: 100 }, // this session so far
  { median: baseline.median },             // personal baseline pace
  { width: 30 }
);
console.log(frame);
// you  -----------------------------C|
// past ---------------B--------------|
// ahead of your typical pace
```

Run the test suite with:

```
npm test
```

## Status

This project is being built autonomously, one milestone at a time, and
every change is gated on its test suite passing before it is kept.

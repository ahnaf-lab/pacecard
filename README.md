# pacecard

A coding-agent plugin that benchmarks each session's tool-call latency and
turnaround against your own historical baseline, rendering a live
photo-finish racetrack in the status line showing whether you're ahead of
or behind your typical pace. It stores per-session timing locally and
never phones home.

The latency sampler turns raw tool-call hook events and transcript logs
into timestamped tool-call latency samples. Two sources are supported:

- **Live hook events** (`src/liveSampler.js`, `src/hookEvent.js`) — normalizes
  `PreToolUse` / `PostToolUse` hook payloads delivered on stdin during the
  current session, and pairs them into `{ toolName, startTime, endTime,
  latencyMs }` samples using the process clock.
- **Historical transcripts** (`src/transcriptSampler.js`) — parses a saved
  coding-session transcript (JSONL) and pairs each `tool_use` block with its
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

This milestone wires the renderer into the status line itself, so the
racetrack frame updates on every tool call instead of being something you
have to call manually.

- **Session state store** (`src/sessionState.js`) — the host agent runs each
  hook as its own short-lived process, so there's no shared memory to hold
  a `LiveSampler` instance across a `PreToolUse`/`PostToolUse` pair. This
  persists the same FIFO start-time matching to one small JSON file per
  session, and tracks the session's running sample count and total latency
  so a current-pace snapshot survives across process boundaries too.
- **Status-line cache** (`src/statusLineCache.js`) — the status-line
  command runs on its own refresh cadence and has to return instantly, so
  it never recomputes the frame itself. Rendering happens once, right when
  a tool call finishes (which is when the latency data is available); the
  rendered text is cached per session and the status-line command just
  reads it back.
- **Wiring** (`src/statusLineHook.js`, `bin/pacecard-tool-event.js`,
  `bin/pacecard-statusline.js`) — `handleToolUseEvent` is what
  `bin/pacecard-tool-event.js` calls for each `PreToolUse`/`PostToolUse`
  hook event: it updates the session state, and on a completed call,
  appends the sample to the durable store, recomputes the personal
  baseline (excluding the in-progress session), and caches a fresh frame.
  `readStatusLineFrame` is what `bin/pacecard-statusline.js` calls to print
  that cached frame, falling back to both racers at the start line before
  the session's first tool call.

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

Wiring the racetrack into an actual status line, updated on every tool
call, is two small scripts plus settings:

```js
const { handleToolUseEvent, readStatusLineFrame } = require('./src/index.js');

// Call this once per PreToolUse/PostToolUse hook event (bin/pacecard-tool-event.js
// does exactly this, reading the hook's JSON payload from stdin).
handleToolUseEvent(hookEventJson);

// Call this on every status-line refresh (bin/pacecard-statusline.js does
// this, reading { session_id } from stdin and printing the result).
const frame = readStatusLineFrame(sessionId);
console.log(frame);
```

To wire those scripts into a host agent's own hook and status-line
settings, point the relevant hook events and the status-line command at
them, e.g.:

```json
{
  "hooks": {
    "PreToolUse": [{ "matcher": "", "hooks": [{ "type": "command", "command": "node /path/to/pacecard/bin/pacecard-tool-event.js" }] }],
    "PostToolUse": [{ "matcher": "", "hooks": [{ "type": "command", "command": "node /path/to/pacecard/bin/pacecard-tool-event.js" }] }]
  },
  "statusLine": {
    "type": "command",
    "command": "node /path/to/pacecard/bin/pacecard-statusline.js"
  }
}
```

Each `PreToolUse`/`PostToolUse` hook event is delivered as a JSON payload
on stdin, and the status-line command is invoked with `{ "session_id": ... }`
on stdin and is expected to print the frame to stdout.

All on-disk state lives under `~/.pacecard` by default; set the
`PACECARD_HOME` environment variable to use a different location.

This milestone adds golden-frame tests (`test/golden.test.js`): a fixed,
hand-timed sequence of `PreToolUse`/`PostToolUse` events — one historical
session that establishes a known baseline, then a live session's tool
calls — is replayed through `handleToolUseEvent` with a fake clock, and
the resulting racetrack frames are compared byte-for-byte against pinned
expected strings. This pins the renderer's exact output (spacing, glyph
placement, line breaks) against regressions, and separately checks that
replaying the same fixed sequence twice is fully deterministic.

Run the test suite with:

```
npm test
```

## Status

This project is being built autonomously, one milestone at a time, and
every change is gated on its test suite passing before it is kept.

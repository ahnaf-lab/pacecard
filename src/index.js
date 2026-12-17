'use strict';

const { parseHookEvent, HookEventError } = require('./hookEvent');
const { LiveSampler } = require('./liveSampler');
const {
  parseTranscriptLine,
  extractToolUseStarts,
  extractToolResults,
  extractSamplesFromTranscript,
} = require('./transcriptSampler');
const { SampleStore, defaultStorePath } = require('./sampleStore');
const {
  computeStats,
  computeRollingBaseline,
  computeRollingBaselinesByTool,
} = require('./baseline');
const {
  computeDistance,
  distanceToPosition,
  describeStatus,
  renderRacetrackFrame,
} = require('./racetrack');
const { SessionStateStore, defaultStateDir } = require('./sessionState');
const { StatusLineCache, defaultCacheDir } = require('./statusLineCache');
const {
  handleToolUseEvent,
  readStatusLineFrame,
  DEFAULT_FRAME,
} = require('./statusLineHook');

module.exports = {
  parseHookEvent,
  HookEventError,
  LiveSampler,
  parseTranscriptLine,
  extractToolUseStarts,
  extractToolResults,
  extractSamplesFromTranscript,
  SampleStore,
  defaultStorePath,
  computeStats,
  computeRollingBaseline,
  computeRollingBaselinesByTool,
  computeDistance,
  distanceToPosition,
  describeStatus,
  renderRacetrackFrame,
  SessionStateStore,
  defaultStateDir,
  StatusLineCache,
  defaultCacheDir,
  handleToolUseEvent,
  readStatusLineFrame,
  DEFAULT_FRAME,
};

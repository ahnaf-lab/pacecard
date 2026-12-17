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
};

'use strict';

const DEFAULT_WIDTH = 30;
const CURRENT_GLYPH = 'C';
const BASELINE_GLYPH = 'B';
const TRACK_CHAR = '-';
const FINISH_CHAR = '|';

/**
 * "Distance" a racer has covered after elapsedMs of racing at a given pace
 * (ms per tool call). Lower latency means more distance covered per unit of
 * elapsed time, so a racer with a faster personal pace pulls ahead — the
 * same relationship a runner's pace-per-mile has to distance covered.
 */
function computeDistance(elapsedMs, paceMs) {
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  if (typeof paceMs !== 'number' || !Number.isFinite(paceMs) || paceMs <= 0) return 0;
  return elapsedMs / paceMs;
}

/**
 * Maps a racer's distance onto a track of the given width, scaled so the
 * current leader (maxDistance) always sits at the far right. This keeps the
 * frame a relative photo-finish view instead of needing a fixed absolute
 * scale that would mostly sit empty or overflow.
 */
function distanceToPosition(distance, maxDistance, width) {
  if (!(maxDistance > 0)) return 0;
  const fraction = distance / maxDistance;
  const pos = Math.round(fraction * (width - 1));
  return Math.min(Math.max(pos, 0), width - 1);
}

/** Renders one racer's lane as `label <dashes><glyph><dashes>|`. */
function renderLane(label, position, width, glyph) {
  const track = new Array(width).fill(TRACK_CHAR);
  track[position] = glyph;
  return `${label} ${track.join('')}${FINISH_CHAR}`;
}

/** Plain-English readout of who is ahead, for status lines without color. */
function describeStatus(currentPosition, baselinePosition) {
  if (currentPosition > baselinePosition) return 'ahead of your typical pace';
  if (currentPosition < baselinePosition) return 'behind your typical pace';
  return 'even with your typical pace';
}

/**
 * Pure function of (current, baseline) -> ASCII racetrack frame.
 *
 * current:  { elapsedMs, avgLatencyMs } — how long this session has been
 *           running and its average tool-call latency so far.
 * baseline: { median } — the personal baseline pace from computeRollingBaseline.
 * options:  { width, currentLabel, baselineLabel }
 */
function renderRacetrackFrame(current = {}, baseline = {}, options = {}) {
  const width = options.width ?? DEFAULT_WIDTH;
  if (!Number.isInteger(width) || width < 1) {
    throw new RangeError('width must be a positive integer');
  }

  const elapsedMs = current.elapsedMs ?? 0;
  const currentPaceMs = current.avgLatencyMs ?? null;
  const baselinePaceMs = baseline.median ?? null;

  const currentDistance = computeDistance(elapsedMs, currentPaceMs);
  const baselineDistance = computeDistance(elapsedMs, baselinePaceMs);
  const maxDistance = Math.max(currentDistance, baselineDistance);

  const currentPosition = distanceToPosition(currentDistance, maxDistance, width);
  const baselinePosition = distanceToPosition(baselineDistance, maxDistance, width);

  const currentLabel = options.currentLabel ?? 'you ';
  const baselineLabel = options.baselineLabel ?? 'past';

  const lines = [
    renderLane(currentLabel, currentPosition, width, CURRENT_GLYPH),
    renderLane(baselineLabel, baselinePosition, width, BASELINE_GLYPH),
    describeStatus(currentPosition, baselinePosition),
  ];

  return lines.join('\n');
}

module.exports = {
  computeDistance,
  distanceToPosition,
  renderLane,
  describeStatus,
  renderRacetrackFrame,
};

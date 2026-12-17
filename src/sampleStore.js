'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pacecardHome } = require('./paths');

/**
 * Default on-disk location for stored samples: a single JSONL file under
 * the user's home directory. Kept outside the project tree since samples
 * accumulate across many unrelated projects/sessions.
 */
function defaultStorePath() {
  return path.join(pacecardHome(), 'samples.jsonl');
}

/**
 * Append-only local store for tool-call latency samples, used to persist
 * each session's samples so later sessions can compute a historical
 * baseline from them. Storage is a JSONL file; malformed lines (e.g. a
 * truncated trailing write) are skipped on read rather than failing the
 * whole load.
 */
class SampleStore {
  constructor(filePath = defaultStorePath()) {
    this._filePath = filePath;
  }

  get filePath() {
    return this._filePath;
  }

  appendSamples(samples) {
    if (!Array.isArray(samples) || samples.length === 0) return;
    fs.mkdirSync(path.dirname(this._filePath), { recursive: true });
    const lines = samples.map((sample) => JSON.stringify(sample)).join('\n') + '\n';
    fs.appendFileSync(this._filePath, lines, 'utf8');
  }

  loadSamples() {
    let text;
    try {
      text = fs.readFileSync(this._filePath, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }

    const samples = [];
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        samples.push(JSON.parse(trimmed));
      } catch {
        // skip a malformed/truncated line rather than failing the whole load
      }
    }
    return samples;
  }
}

module.exports = { SampleStore, defaultStorePath };

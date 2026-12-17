'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pacecardHome } = require('./paths');

function defaultCacheDir() {
  return path.join(pacecardHome(), 'statusline');
}

/**
 * Persists the most recently rendered racetrack frame for a session.
 * Rendering happens on each tool-call event (which has the latency data
 * and the time to compute); reading it back is what the status-line
 * command does on every refresh, so it just has to be fast and can skip
 * recomputing anything.
 */
class StatusLineCache {
  constructor(dir = defaultCacheDir()) {
    this._dir = dir;
  }

  _filePath(sessionId) {
    return path.join(this._dir, `${sessionId}.txt`);
  }

  write(sessionId, frame) {
    fs.mkdirSync(this._dir, { recursive: true });
    fs.writeFileSync(this._filePath(sessionId), frame, 'utf8');
  }

  read(sessionId) {
    try {
      return fs.readFileSync(this._filePath(sessionId), 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
  }
}

module.exports = { StatusLineCache, defaultCacheDir };

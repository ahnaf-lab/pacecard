'use strict';

const path = require('node:path');
const os = require('node:os');

/**
 * Root directory for all of pacecard's on-disk state. Defaults to
 * ~/.pacecard, but honors PACECARD_HOME so tests (and users who want their
 * data elsewhere) don't have to touch the real home directory.
 */
function pacecardHome() {
  return process.env.PACECARD_HOME || path.join(os.homedir(), '.pacecard');
}

module.exports = { pacecardHome };

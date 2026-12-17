'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { StatusLineCache } = require('../src/statusLineCache');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pacecard-cache-'));
}

test('read returns null when nothing has been cached yet', () => {
  const cache = new StatusLineCache(tempDir());
  assert.equal(cache.read('sess-1'), null);
});

test('write then read round-trips the frame text', () => {
  const cache = new StatusLineCache(tempDir());
  cache.write('sess-1', 'you  ----C|\npast --B----|');

  assert.equal(cache.read('sess-1'), 'you  ----C|\npast --B----|');
});

test('frames are isolated per session id', () => {
  const cache = new StatusLineCache(tempDir());
  cache.write('sess-1', 'frame-one');
  cache.write('sess-2', 'frame-two');

  assert.equal(cache.read('sess-1'), 'frame-one');
  assert.equal(cache.read('sess-2'), 'frame-two');
});

test('a later write overwrites the earlier cached frame', () => {
  const cache = new StatusLineCache(tempDir());
  cache.write('sess-1', 'old frame');
  cache.write('sess-1', 'new frame');

  assert.equal(cache.read('sess-1'), 'new frame');
});

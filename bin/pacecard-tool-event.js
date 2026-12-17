#!/usr/bin/env node
'use strict';

const { handleToolUseEvent } = require('../src/statusLineHook');

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}

async function main() {
  const raw = await readStdin();
  if (!raw.trim()) return;

  try {
    handleToolUseEvent(raw);
  } catch (err) {
    // A hook failing here must never block the tool call it's observing.
    process.stderr.write(`pacecard: failed to process tool event: ${err.message}\n`);
  }
}

main();

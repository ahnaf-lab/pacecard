#!/usr/bin/env node
'use strict';

const { readStatusLineFrame } = require('../src/statusLineHook');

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

  let sessionId = null;
  try {
    const payload = JSON.parse(raw);
    if (payload && typeof payload.session_id === 'string') sessionId = payload.session_id;
  } catch {
    sessionId = null;
  }

  if (!sessionId) {
    process.stdout.write('pacecard: no active session\n');
    return;
  }

  process.stdout.write(`${readStatusLineFrame(sessionId)}\n`);
}

main();

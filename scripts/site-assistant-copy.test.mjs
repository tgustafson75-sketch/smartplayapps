// js/site-assistant.js is a byte-identical copy of the shared Aiva widget (smartplay-build-engine
// public/site-assistant/widget.js). Fails on drift when that checkout is present; skips loudly when it isn't.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const SRC = process.env.SITE_ASSISTANT_SRC || path.join(homedir(), 'smartplay-build-engine/public/site-assistant/widget.js');
const COPY = new URL('../js/site-assistant.js', import.meta.url);

test('site assistant widget matches the shared source', { skip: !existsSync(SRC) && `shared source not found at ${SRC}` }, () => {
  assert.equal(readFileSync(COPY, 'utf8'), readFileSync(SRC, 'utf8'), 'js/site-assistant.js drifted from the shared widget; copy it again');
});

test('widget shows nothing until the server says the chat is on', () => {
  const js = readFileSync(COPY, 'utf8');
  assert.match(js, /if \(!c \|\| !c\.enabled\) return;/);
  assert.match(js, /data-aiva-open/);
});

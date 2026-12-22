import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { pipeRedactedOutput } from '../s2-auth-log-redaction.mjs';

async function waitForPipeFlush(source) {
  await once(source, 'end');
  await new Promise((resolve) => setImmediate(resolve));
}

test('redacts verification tokens across output chunks while preserving diagnostics', async () => {
  const token = randomBytes(24).toString('base64url');
  const line = `GET /api/auth/verify-email?token=${token}&callbackURL=%2Fen%2Faccount%2Fverified 200\n`;
  const splitAt = line.indexOf(token) + Math.floor(token.length / 2);
  const source = new PassThrough();
  const destination = new PassThrough();
  const chunks = [];
  const sourceEnded = waitForPipeFlush(source);

  destination.on('data', (chunk) => chunks.push(chunk));
  pipeRedactedOutput(source, destination);
  source.write(line.slice(0, splitAt));
  source.end(line.slice(splitAt));
  await sourceEnded;

  const output = Buffer.concat(chunks).toString('utf8');
  assert.equal(output.includes(token), false, 'verification token must not reach runner output');
  assert.match(output, /GET \/api\/auth\/verify-email\?token=\[REDACTED\]&callbackURL=/);
  assert.match(output, / 200\n$/);
});

test('redacts other credential query values without hiding unrelated diagnostics', async () => {
  const secret = randomBytes(24).toString('base64url');
  const source = new PassThrough();
  const destination = new PassThrough();
  const chunks = [];
  const sourceEnded = waitForPipeFlush(source);
  destination.on('data', (chunk) => chunks.push(chunk));
  pipeRedactedOutput(source, destination);
  source.end(`GET /callback?locale=vi&access_token=${secret} status=401\nready on 3210\n`);
  await sourceEnded;

  const output = Buffer.concat(chunks).toString('utf8');
  assert.equal(output.includes(secret), false, 'credential query value must not reach runner output');
  assert.match(output, /locale=vi&access_token=\[REDACTED\] status=401/);
  assert.match(output, /ready on 3210/);
});

test('redacts the password-reset credential from the request path', async () => {
  const token = randomBytes(24).toString('base64url');
  const source = new PassThrough();
  const destination = new PassThrough();
  const chunks = [];
  const sourceEnded = waitForPipeFlush(source);
  destination.on('data', (chunk) => chunks.push(chunk));
  pipeRedactedOutput(source, destination);
  source.end(`GET /api/auth/reset-password/${token}?callbackURL=%2Fen%2Faccount%2Freset-password 302\n`);
  await sourceEnded;

  const output = Buffer.concat(chunks).toString('utf8');
  assert.equal(output.includes(token), false, 'password-reset token must not reach runner output');
  assert.match(output, /GET \/api\/auth\/reset-password\/\[REDACTED\]\?callbackURL=/);
  assert.match(output, / 302\n$/);
});

test('flushes the final unterminated line without ending shared runner output', async () => {
  const source = new PassThrough();
  const destination = new PassThrough();
  const chunks = [];
  const sourceEnded = waitForPipeFlush(source);
  destination.on('data', (chunk) => chunks.push(chunk));
  pipeRedactedOutput(source, destination);

  source.end('runner cleanup complete');
  await sourceEnded;

  assert.equal(Buffer.concat(chunks).toString('utf8'), 'runner cleanup complete');
  assert.equal(destination.writableEnded, false, 'shared process stdio must remain writable after child output ends');
});

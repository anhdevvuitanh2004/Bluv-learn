import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, readdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const scriptPath = fileURLToPath(new URL('../run-e2e-fixture-app.mjs', import.meta.url));
const temporaryPrefix = 'bluv-s0-isolated-e2e-';
const ports = [3100, 3101, 3102, 3103, 3104, 3105];
const startupFile = 'src/app/[locale]/books/[slug]/lessons/[lesson]/page.tsx';

async function invocationRoots() {
  return (await readdir(tmpdir(), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(temporaryPrefix))
    .map((entry) => join(tmpdir(), entry.name));
}

async function waitForFile(path, child, output) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Supervisor exited before reaching the copy checkpoint. Output: ${output()}`);
    }
    try {
      await access(path);
      return;
    } catch {
      await delay(5);
    }
  }
  throw new Error(`Timed out waiting for the final app copy to begin. Output: ${output()}`);
}

async function assertPortsFree() {
  for (const port of ports) {
    await new Promise((resolve, reject) => {
      const server = createServer();
      server.once('error', () => reject(new Error(`Fixture child remains on port ${port}.`)));
      server.listen(port, '127.0.0.1', () => server.close((error) => (error ? reject(error) : resolve())));
    });
  }
}

test('SIGTERM during an application copy waits for preparation, then cleans this invocation', async (t) => {
  const rootsBefore = new Set(await invocationRoots());
  const child = spawn(process.execPath, [scriptPath], { stdio: ['ignore', 'ignore', 'pipe'] });
  let output = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  t.after(() => {
    if (child.exitCode === null) child.kill('SIGKILL');
  });

  const deadline = Date.now() + 15_000;
  let targetRoot;
  while (Date.now() < deadline && !targetRoot) {
    if (child.exitCode !== null) {
      throw new Error(`Supervisor exited before creating its temporary root. Output: ${output}`);
    }
    const roots = await invocationRoots();
    targetRoot = roots.find((root) => !rootsBefore.has(root));
    if (!targetRoot) await delay(5);
  }
  assert.ok(targetRoot, `Supervisor did not create a temporary root. Output: ${output}`);

  await waitForFile(join(targetRoot, 'database-english-only-app', startupFile), child, () => output);
  child.kill('SIGTERM');

  const exitCode = await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Supervisor did not stop after SIGTERM. Output: ${output}`)),
      20_000,
    );
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      resolve({ code, signal });
    });
  });

  assert.deepEqual(exitCode, { code: 0, signal: null }, output);
  assert.equal((await invocationRoots()).filter((root) => !rootsBefore.has(root)).length, 0);
  await assertPortsFree();
});

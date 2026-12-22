import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { access } from 'node:fs/promises';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const host = '127.0.0.1';
const runnerPath = join(sourceRoot, 'scripts/run-s2-auth-fixture-app.mjs');
const pgCtl = '/Library/PostgreSQL/17/bin/pg_ctl';
assert.equal(process.versions.node, '24.24.0', 'The cleanup regression requires pinned Node 24.24.0.');
let output = '';
let errorOutput = '';

function sleep(milliseconds) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds));
}

function waitForExit(child, timeoutMs) {
  return new Promise((resolveExit, rejectExit) => {
    const timer = setTimeout(() => rejectExit(new Error('S2 fixture supervisor cleanup timed out.')), timeoutMs);
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolveExit({ code, signal });
    });
  });
}

async function waitForReady(child) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`S2 fixture supervisor exited before readiness.\n${output}\n${errorOutput}`);
    }
    try {
      const response = await fetch('http://127.0.0.1:3215/ready');
      if (response.ok) return;
    } catch {
      // The isolated runner is still starting.
    }
    await sleep(250);
  }
  throw new Error(`S2 fixture supervisor did not become ready.\n${output}\n${errorOutput}`);
}

async function assertPortFree(port) {
  await new Promise((resolveListen, rejectListen) => {
    const server = createServer();
    server.once('error', () => rejectListen(new Error(`S2 fixture port ${port} remains occupied.`)));
    server.listen(port, host, () => server.close((error) => (error ? rejectListen(error) : resolveListen())));
  });
}

function stopOwnedProcessGroup(pid) {
  if (!pid) return;
  try {
    process.kill(-pid, 'SIGTERM');
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ESRCH') return;
    throw error;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ESRCH') return;
    throw error;
  }
}

function stopTemporaryDatabase(root) {
  if (!root) return;
  const dataDirectory = join(root, 'postgres-data');
  const status = spawnSync(pgCtl, ['-D', dataDirectory, 'status'], { encoding: 'utf8', stdio: 'ignore' });
  if (status.error) throw status.error;
  if (status.status === 0) {
    const stop = spawnSync(pgCtl, ['-D', dataDirectory, '-m', 'fast', '-w', 'stop'], {
      encoding: 'utf8',
      stdio: 'ignore',
    });
    if (stop.error) throw stop.error;
    if (stop.status !== 0) throw new Error('The exact S2 fixture PostgreSQL cluster could not be stopped.');
  } else if (status.status !== 3) {
    throw new Error('Could not determine the exact S2 fixture PostgreSQL cluster status.');
  }
}

const runner = spawn(process.execPath, [runnerPath], {
  cwd: sourceRoot,
  env: process.env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
runner.stdout.on('data', (chunk) => {
  output += chunk.toString();
});
runner.stderr.on('data', (chunk) => {
  errorOutput += chunk.toString();
});

try {
  await waitForReady(runner);
  const root = /S2 fixture root: ([^\s]+)/.exec(output)?.[1];
  const groupId = Number(/S2 Next process group: (\d+)/.exec(output)?.[1]);
  assert.ok(root, `Fixture root was not reported.\n${output}`);
  assert.ok(groupId > 0, `Next process group was not reported.\n${output}`);

  runner.kill('SIGTERM');
  const result = await waitForExit(runner, 20_000);
  assert.equal(result.code, 0, `S2 fixture runner did not exit cleanly.\n${output}\n${errorOutput}`);
  assert.match(output, /Stopped isolated PostgreSQL and confirmed its temporary cluster is offline\./);
  await assertPortFree(3210);
  await assertPortFree(3215);
  await assert.rejects(access(root), { code: 'ENOENT' });
  process.stdout.write(
    'S2 cleanup regression passed: Next process group stopped, ports 3210/3215 are free, and the verified offline PostgreSQL temp tree is removed.\n',
  );
} catch (error) {
  runner.kill('SIGTERM');
  if (runner.exitCode === null && runner.signalCode === null) {
    await Promise.race([
      waitForExit(runner, 5_000).then(
        () => true,
        () => false,
      ),
      sleep(5_000).then(() => false),
    ]);
  }
  if (runner.exitCode === null && runner.signalCode === null) {
    runner.kill('SIGKILL');
  }
  const root = /S2 fixture root: ([^\s]+)/.exec(output)?.[1];
  const groupId = Number(/S2 Next process group: (\d+)/.exec(output)?.[1]);
  stopOwnedProcessGroup(groupId);
  stopTemporaryDatabase(root);
  const detail = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${detail}\n${output}\n${errorOutput}`);
  process.exitCode = 1;
}

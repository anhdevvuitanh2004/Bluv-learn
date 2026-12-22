import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url));
const backupScript = path.join(repositoryRoot, 'ops/scripts/backup-postgres.sh');
const backupConfigurationKeys = [
  'BLUV_BACKUP_ENABLED',
  'PGHOST',
  'PGPORT',
  'PGDATABASE',
  'PGUSER',
  'PGPASSFILE',
  'BLUV_BACKUP_PG_BIN_DIR',
  'BLUV_BACKUP_EXPECTED_SERVER_ADDRESS',
  'BLUV_BACKUP_SSL_ROOT_CERT',
  'BLUV_BACKUP_OUTPUT_DIR',
  'BLUV_BACKUP_ENCRYPTION_ADAPTER',
];
const configuredOutputPathSentinel = 'SYNTHETIC_CONFIGURED_OUTPUT_PATH_SENTINEL';

function cleanCommandArgs(env, script = backupScript) {
  return [
    '-i',
    'PATH=/usr/bin:/bin:/usr/sbin:/sbin',
    'HOME=/nonexistent',
    'TMPDIR=/tmp',
    'LANG=C',
    'LC_ALL=C',
    'TZ=UTC',
    ...backupConfigurationKeys.map((key) => `${key}=${env[key] ?? ''}`),
    '/bin/bash',
    '--noprofile',
    '--norc',
    script,
  ];
}

function quoteShell(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

async function makeFixture({
  serverAddress = '192.0.2.14',
  expectedServerAddress = '192.0.2.14',
  blockDump = false,
  enabled = 'YES',
  hostilePath = false,
  shellStartupAttack = false,
  unsafeAdapter = null,
  outputMode = null,
  unsafeOutputAncestor = false,
  collideChecksum = false,
  passfileMode = 0o600,
  sslRootCertMode = 0o600,
  diagnosticSentinel = false,
  diagnosticPathSentinel = false,
} = {}) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'bluv-backup-script-test-')));
  const unsafeOutputParent = unsafeOutputAncestor
    ? await realpath(await mkdtemp(path.join(os.tmpdir(), 'bluv-backup-unsafe-parent-')))
    : null;
  if (unsafeOutputParent) await chmod(unsafeOutputParent, 0o777);
  const bin = path.join(root, 'bin');
  const hostileBin = path.join(root, 'hostile-bin');
  const output = path.join(
    unsafeOutputParent ?? root,
    diagnosticPathSentinel ? configuredOutputPathSentinel : 'output',
  );
  const secrets = path.join(root, 'secrets');
  await Promise.all([mkdir(bin), mkdir(hostileBin), mkdir(output), mkdir(secrets)]);

  const psqlEnvironment = path.join(root, 'psql-env.txt');
  const dumpEnvironment = path.join(root, 'pg-dump-env.txt');
  const encryptionEnvironment = path.join(root, 'encryption-adapter-env.txt');
  const dumpArguments = path.join(root, 'pg-dump-args.txt');
  const dumpMarker = path.join(root, 'pg-dump-started');
  const hostileInvocations = path.join(root, 'hostile-path-invocations.txt');
  const bashEnvFile = path.join(root, 'hostile-bash-env.sh');
  const bashEnvMarker = path.join(root, 'bash-env-ran');
  const shellFunctionMarker = path.join(root, 'exported-function-ran');
  const psql = `#!/bin/sh\nenv > ${quoteShell(psqlEnvironment)}\n${diagnosticSentinel ? "printf '%s\\n' 'SENSITIVE_CLIENT_DIAGNOSTIC' >&2\n" : ''}printf '%s|%s|%s|%s\\n' 'source_db' 'backup_user' '${serverAddress}' '5432'\n`;
  const dumpBehavior = blockDump ? `touch ${quoteShell(dumpMarker)}\nwhile :; do sleep 1; done\n` : '';
  const pgDump = `#!/bin/sh
env > ${quoteShell(dumpEnvironment)}
printf '%s\\n' "$@" > ${quoteShell(dumpArguments)}
${diagnosticSentinel ? "printf '%s\\n' 'SENSITIVE_CLIENT_DIAGNOSTIC' >&2\n" : ''}
output=''
previous=''
for argument do
  if [ "$previous" = '--file' ]; then output="$argument"; fi
  case "$argument" in --file=*) output="$(printf '%s' "$argument" | sed 's/^--file=//')";; esac
  previous="$argument"
done
if [ "$output" = '-' ] || [ -z "$output" ]; then
  printf 'synthetic-dump-bytes'
else
  printf 'synthetic-dump-bytes' > "$output"
fi
${dumpBehavior}`;
  const encryptor = `#!/usr/bin/python3
import base64
import os
import sys

with open(${JSON.stringify(encryptionEnvironment)}, 'w', encoding='utf-8') as environment:
    environment.write('\\n'.join(f'{key}={value}' for key, value in sorted(os.environ.items())))
    environment.write('\\n')
${diagnosticSentinel ? "print('SENSITIVE_CLIENT_DIAGNOSTIC', file=sys.stderr)" : ''}
${
  collideChecksum
    ? `archive_names = [name for name in os.listdir(os.environ['TMPDIR']) if name.endswith('.dump.enc')]
assert len(archive_names) == 1
with open(os.path.join(${JSON.stringify(output)}, archive_names[0] + '.sha256'), 'w', encoding='utf-8') as collision:
    collision.write('pre-existing collision\\n')`
    : ''
}
sys.stdout.buffer.write(b'MOCK-ENCRYPTED:')
sys.stdout.buffer.write(base64.b64encode(sys.stdin.buffer.read()))
`;
  await writeFile(bashEnvFile, `printf 'BASH_ENV\\n' >> ${quoteShell(bashEnvMarker)}\n`);
  for (const [name, contents] of [
    ['psql', psql],
    ['pg_dump', pgDump],
  ]) {
    const file = path.join(bin, name);
    await writeFile(file, contents);
    await chmod(file, 0o755);
  }
  const encryptionAdapter = path.join(root, 'mock-encryption-adapter');
  await writeFile(encryptionAdapter, encryptor);
  await chmod(encryptionAdapter, 0o755);
  let envAdapterPath = encryptionAdapter;

  for (const name of ['bash', 'psql', 'pg_dump', 'python3', 'sha256sum', 'cut', 'mktemp', 'ln', 'rm', 'date']) {
    const shimPath = path.join(hostileBin, name);
    await writeFile(shimPath, `#!/bin/sh\nprintf '%s\\n' '${name}' >> ${quoteShell(hostileInvocations)}\nexit 97\n`);
    await chmod(shimPath, 0o755);
  }

  const passfile = path.join(secrets, 'pgpass');
  const sslRootCert = path.join(secrets, 'root.crt');
  await writeFile(passfile, 'synthetic credential fixture\n', { mode: passfileMode });
  await writeFile(sslRootCert, 'synthetic certificate fixture\n', { mode: 0o600 });
  if (sslRootCertMode !== 0o600) await chmod(sslRootCert, sslRootCertMode);
  if (unsafeAdapter === 'writable') await chmod(encryptionAdapter, 0o777);
  if (unsafeAdapter === 'symlink') {
    const linkedAdapter = path.join(root, 'linked-encryption-adapter');
    await symlink(encryptionAdapter, linkedAdapter);
    envAdapterPath = linkedAdapter;
  }
  if (outputMode !== null) await chmod(output, outputMode);

  const env = {
    PATH: `${hostilePath ? hostileBin + ':' : ''}${bin}:/usr/bin:/bin`,
    HOME: root,
    ...(enabled === null ? {} : { BLUV_BACKUP_ENABLED: enabled }),
    BLUV_BACKUP_EXPECTED_SERVER_ADDRESS: expectedServerAddress,
    BLUV_BACKUP_SSL_ROOT_CERT: sslRootCert,
    BLUV_BACKUP_OUTPUT_DIR: await realpath(output),
    BLUV_BACKUP_ENCRYPTION_ADAPTER: envAdapterPath ?? encryptionAdapter,
    PGHOST: 'source.example.test',
    PGHOSTADDR: '198.51.100.77',
    PGPORT: '5432',
    PGDATABASE: 'source_db',
    PGUSER: 'backup_user',
    PGPASSFILE: passfile,
    PGPASSWORD: 'hostile-password-sentinel',
    PGSERVICE: 'hostile-service-sentinel',
    PGSERVICEFILE: '/untrusted/service-file',
    PGOPTIONS: 'hostile-options-sentinel',
    PGSSLMODE: 'disable',
    AWS_ACCESS_KEY_ID: 'hostile-cloud-key-id-sentinel',
    AWS_SECRET_ACCESS_KEY: 'hostile-cloud-secret-sentinel',
    CUSTOM_ADAPTER_SECRET: 'hostile-adapter-secret-sentinel',
    BLUV_BACKUP_PG_BIN_DIR: await realpath(bin),
    ...(shellStartupAttack
      ? {
          BASH_ENV: bashEnvFile,
          'BASH_FUNC_date%%': `() { printf 'date\\n' >> ${quoteShell(shellFunctionMarker)}; /bin/date "$@"; }`,
          'BASH_FUNC_mktemp%%': `() { printf 'mktemp\\n' >> ${quoteShell(shellFunctionMarker)}; /usr/bin/mktemp "$@"; }`,
          'BASH_FUNC_ln%%': `() { printf 'ln\\n' >> ${quoteShell(shellFunctionMarker)}; /bin/ln "$@"; }`,
          'BASH_FUNC_rm%%': `() { printf 'rm\\n' >> ${quoteShell(shellFunctionMarker)}; /bin/rm "$@"; }`,
        }
      : {}),
  };

  return {
    root,
    bin,
    output,
    env,
    psqlEnvironment,
    dumpEnvironment,
    encryptionEnvironment,
    dumpArguments,
    dumpMarker,
    hostileBin,
    hostileInvocations,
    bashEnvMarker,
    shellFunctionMarker,
    async cleanup() {
      await rm(root, { recursive: true, force: true });
      if (unsafeOutputParent) await rm(unsafeOutputParent, { recursive: true, force: true });
    },
  };
}

function runBackup(env, script = backupScript) {
  return spawnSync('/usr/bin/env', cleanCommandArgs(env, script), {
    cwd: repositoryRoot,
    env,
    encoding: 'utf8',
  });
}

async function makeFaultingHelperScript(fixture, helper) {
  const faultBin = path.join(fixture.root, `fault-bin-${helper}`);
  await mkdir(faultBin);
  const helperPath = path.join(faultBin, helper === 'digest' ? 'python3' : helper);
  const helperContents =
    helper === 'digest'
      ? [
          '#!/bin/sh',
          'case "${3-}" in',
          '  *hashlib.sha256*) printf \'%s\\n\' "${4-}" >&2; exit 73 ;;',
          'esac',
          'exec /usr/bin/python3 "$@"',
          '',
        ].join('\n')
      : ['#!/bin/sh', 'printf \'%s\\n\' "$@" >&2', 'exit 73', ''].join('\n');
  await writeFile(helperPath, helperContents);
  await chmod(helperPath, 0o755);

  const source = await readFile(backupScript, 'utf8');
  const modified =
    helper === 'digest'
      ? source.replace(
          "readonly python3_command='/usr/bin/python3'",
          `readonly python3_command=${quoteShell(helperPath)}`,
        )
      : source.replace(
          "system_path='/usr/bin:/bin:/usr/sbin:/sbin'",
          `system_path=${quoteShell(`${faultBin}:/usr/bin:/bin:/usr/sbin:/sbin`)}`,
        );
  assert.notEqual(modified, source, `Expected to inject the ${helper} failure shim`);

  const script = path.join(fixture.root, `backup-postgres-${helper}-failure.sh`);
  await writeFile(script, modified);
  return script;
}

async function waitForFile(file, child, output) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Backup script exited before the mock dump started. Output: ${output()}`);
    }
    try {
      await readFile(file);
      return;
    } catch {
      await delay(10);
    }
  }
  throw new Error(`Timed out waiting for the mock dump. Output: ${output()}`);
}

test('clears inherited libpq settings and pins the preflight and dump to the expected server', async (t) => {
  const fixture = await makeFixture();
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);
  assert.equal(result.status, 0, result.stderr);

  const psqlEnvironment = await readFile(fixture.psqlEnvironment, 'utf8');
  const dumpEnvironment = await readFile(fixture.dumpEnvironment, 'utf8');
  for (const captured of [psqlEnvironment, dumpEnvironment]) {
    assert.match(captured, /PGHOSTADDR=192\.0\.2\.14\n/);
    assert.match(captured, /PGSSLMODE=verify-full\n/);
    assert.match(captured, /PGPASSFILE=/);
    assert.doesNotMatch(captured, /PGPASSWORD=/);
    assert.doesNotMatch(captured, /PGSERVICE=/);
    assert.doesNotMatch(captured, /PGSERVICEFILE=/);
    assert.doesNotMatch(captured, /PGOPTIONS=/);
    assert.doesNotMatch(captured, /PGHOSTADDR=198\.51\.100\.77/);
  }

  const dumpArguments = await readFile(fixture.dumpArguments, 'utf8');
  assert.match(dumpArguments, /--host\nsource\.example\.test\n/);
  assert.match(dumpArguments, /--username\nbackup_user\n/);
  const outputFiles = await readdir(fixture.output);
  assert.equal(outputFiles.filter((file) => file.endsWith('.dump.enc')).length, 1);
  assert.equal(outputFiles.filter((file) => file.endsWith('.dump.enc.sha256')).length, 1);
  const archiveName = outputFiles.find((file) => file.endsWith('.dump.enc'));
  const archiveContents = await readFile(path.join(fixture.output, archiveName), 'utf8');
  assert.match(archiveContents, /^MOCK-ENCRYPTED:/);
  assert.doesNotMatch(archiveContents, /synthetic-dump-bytes/);
  assert.equal(
    outputFiles.some((file) => file.startsWith('.bluv-pg-backup.')),
    false,
  );
});

test('executes env -i directly and ignores caller PATH, BASH_ENV, and exported-function hooks', async (t) => {
  const fixture = await makeFixture({ hostilePath: true, shellStartupAttack: true });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);
  assert.equal(result.status, 0, result.stderr);
  await assert.rejects(readFile(fixture.hostileInvocations), { code: 'ENOENT' });
  await assert.rejects(readFile(fixture.bashEnvMarker), { code: 'ENOENT' });
  await assert.rejects(readFile(fixture.shellFunctionMarker), { code: 'ENOENT' });
  const dumpArguments = await readFile(fixture.dumpArguments, 'utf8');
  assert.match(dumpArguments, /--host\nsource\.example\.test\n/);
});

test('rejects direct execution of the non-executable Bash implementation script', async (t) => {
  if (process.platform === 'win32') {
    t.skip('POSIX executable-bit behavior is required');
    return;
  }
  const fixture = await makeFixture({ shellStartupAttack: true });
  t.after(fixture.cleanup);

  const result = spawnSync(backupScript, [], { cwd: repositoryRoot, env: fixture.env, encoding: 'utf8' });
  assert.equal(result.status, null);
  assert.equal(result.error?.code, 'EACCES');
  await assert.rejects(readFile(fixture.bashEnvMarker), { code: 'ENOENT' });
  await assert.rejects(readFile(fixture.shellFunctionMarker), { code: 'ENOENT' });
});

test('rejects a missing or group/world-writable PG tool directory before clients', async (t) => {
  for (const invalidConfiguration of ['missing', 'writable']) {
    await t.test(invalidConfiguration, async (subtest) => {
      const fixture = await makeFixture();
      subtest.after(fixture.cleanup);

      if (invalidConfiguration === 'missing') {
        delete fixture.env.BLUV_BACKUP_PG_BIN_DIR;
      } else {
        await chmod(fixture.bin, 0o777);
      }

      const result = runBackup(fixture.env);
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /BLUV_BACKUP_PG_BIN_DIR|PG tool directory/);
      await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
      await assert.rejects(readFile(fixture.dumpEnvironment), { code: 'ENOENT' });
    });
  }
});

test('rejects non-numeric or multiple expected server addresses before invoking a client', async (t) => {
  for (const expectedServerAddress of [
    '192.0.2.14,198.51.100.77',
    'source.example.test',
    '999.0.2.14',
    'fe80::1%en0',
  ]) {
    await t.test(expectedServerAddress, async (subtest) => {
      const fixture = await makeFixture({ expectedServerAddress });
      subtest.after(fixture.cleanup);

      const result = runBackup(fixture.env);
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /expected server address must be one numeric IPv4 or IPv6 address/);
      await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
      await assert.rejects(readFile(fixture.dumpEnvironment), { code: 'ENOENT' });
    });
  }
});

test('canonicalizes a single numeric IPv6 expected address before the preflight connection', async (t) => {
  const fixture = await makeFixture({
    expectedServerAddress: '2001:0DB8:0000:0000:0000:0000:0000:0001',
    serverAddress: '2001:db8::1',
  });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);
  assert.equal(result.status, 0, result.stderr);
  const environment = await readFile(fixture.psqlEnvironment, 'utf8');
  assert.match(environment, /PGHOSTADDR=2001:db8::1\n/);
});

test('starts the encryption adapter with an explicit non-libpq environment', async (t) => {
  const fixture = await makeFixture();
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);
  assert.equal(result.status, 0, result.stderr);

  const adapterEnvironment = await readFile(fixture.encryptionEnvironment, 'utf8');
  assert.match(adapterEnvironment, /PATH=/);
  assert.doesNotMatch(adapterEnvironment, /^(?:PG[A-Z0-9_]*|BLUV_BACKUP_.*)=/m);
  assert.doesNotMatch(
    adapterEnvironment,
    /hostile-password-sentinel|hostile-options-sentinel|hostile-cloud-key-id-sentinel|hostile-cloud-secret-sentinel|hostile-adapter-secret-sentinel/,
  );
});

test('does not invoke any client when backup is unset or not exactly enabled', async (t) => {
  for (const enabled of [null, '', 'YES ', 'yes', 'NO']) {
    await t.test(JSON.stringify(enabled), async (subtest) => {
      const fixture = await makeFixture({ enabled });
      subtest.after(fixture.cleanup);

      const result = runBackup(fixture.env);
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /disabled/);
      for (const marker of [fixture.psqlEnvironment, fixture.dumpEnvironment, fixture.encryptionEnvironment]) {
        await assert.rejects(readFile(marker), { code: 'ENOENT' });
      }
    });
  }
});

test('rejects a connected source identity mismatch before invoking pg_dump', async (t) => {
  const fixture = await makeFixture({ serverAddress: '192.0.2.99' });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /connected source identity did not match/);
  await assert.rejects(readFile(fixture.dumpEnvironment), { code: 'ENOENT' });
});

test('SIGTERM to the dedicated process group during a mock dump removes temporary output', async (t) => {
  const fixture = await makeFixture({ blockDump: true });
  t.after(fixture.cleanup);

  const child = spawn('/usr/bin/env', cleanCommandArgs(fixture.env), {
    cwd: repositoryRoot,
    detached: true,
    env: fixture.env,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let output = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  t.after(() => {
    if (child.exitCode === null) {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    }
  });

  await waitForFile(fixture.dumpMarker, child, () => output);
  const temporaryDirectory = (await readdir(fixture.output)).find((file) => file.startsWith('.bluv-pg-backup.'));
  assert.ok(temporaryDirectory);
  const temporaryFiles = await readdir(path.join(fixture.output, temporaryDirectory));
  assert.equal(
    temporaryFiles.some((file) => file.endsWith('.dump')),
    false,
  );
  process.kill(-child.pid, 'SIGTERM');

  const exit = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Backup script did not stop. Output: ${output}`)), 10_000);
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      resolve({ code, signal });
    });
  });
  assert.notEqual(exit.code, 0, output);
  assert.equal(
    (await readdir(fixture.output)).some((file) => file.startsWith('.bluv-pg-backup.')),
    false,
  );
  assert.deepEqual(
    (await readdir(fixture.output)).filter((file) => file.endsWith('.dump.enc')),
    [],
  );
});

test('rejects a symlink encryption adapter before opening the database', async (t) => {
  const fixture = await makeFixture({ unsafeAdapter: 'symlink' });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ENCRYPTION_ADAPTER/i);
  await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
  assert.deepEqual(await readdir(fixture.output), []);
});

test('rejects a group/world-writable encryption adapter before opening the database', async (t) => {
  const fixture = await makeFixture({ unsafeAdapter: 'writable' });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /encryption adapter/i);
  await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
  assert.deepEqual(await readdir(fixture.output), []);
});

test('rejects a group/world-writable backup directory before opening the database', async (t) => {
  const fixture = await makeFixture({ outputMode: 0o777 });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output directory/i);
  await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
  assert.deepEqual(await readdir(fixture.output), []);
});

test('rejects a protected output directory below a writable non-sticky ancestor', async (t) => {
  const fixture = await makeFixture({ unsafeOutputAncestor: true });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output directory/i);
  await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
  assert.deepEqual(await readdir(fixture.output), []);
});

test('removes the first publication link when checksum publication collides', async (t) => {
  const fixture = await makeFixture({ collideChecksum: true });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /publish checksum/i);
  const names = await readdir(fixture.output);
  assert.deepEqual(
    names.filter((file) => file.endsWith('.dump.enc')),
    [],
  );
  assert.equal(names.filter((file) => file.endsWith('.dump.enc.sha256')).length, 1);
  const checksumPath = names.find((file) => file.endsWith('.dump.enc.sha256'));
  assert.equal(await readFile(path.join(fixture.output, checksumPath), 'utf8'), 'pre-existing collision\n');
  assert.equal(
    names.some((file) => file.startsWith('.bluv-pg-backup.')),
    false,
  );
});

test('rejects a group/world-readable password file before opening the database', async (t) => {
  const fixture = await makeFixture({ passfileMode: 0o644 });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /PGPASSFILE/i);
  await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
  assert.deepEqual(await readdir(fixture.output), []);
});

test('rejects a group/world-writable TLS root certificate before opening the database', async (t) => {
  const fixture = await makeFixture({ sslRootCertMode: 0o666 });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /TLS root certificate/i);
  await assert.rejects(readFile(fixture.psqlEnvironment), { code: 'ENOENT' });
  assert.deepEqual(await readdir(fixture.output), []);
});

test('does not forward client or adapter diagnostic output to scheduler logs', async (t) => {
  const fixture = await makeFixture({ diagnosticSentinel: true });
  t.after(fixture.cleanup);

  const result = runBackup(fixture.env);

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /SENSITIVE_CLIENT_DIAGNOSTIC/);
  assert.doesNotMatch(result.stderr, /SENSITIVE_CLIENT_DIAGNOSTIC/);
});

test('maps filesystem and digest helper failures without logging configured output paths', async (t) => {
  const cases = [
    ['mktemp', /could not create private backup work directory/],
    ['ln', /could not publish encrypted artifact without overwriting/],
    ['rm', /cleanup could not remove all private or incomplete artifacts/],
    ['digest', /could not compute a SHA-256 digest/],
  ];

  for (const [helper, genericFailure] of cases) {
    await t.test(helper, async (subtest) => {
      const fixture = await makeFixture({ diagnosticPathSentinel: true });
      subtest.after(fixture.cleanup);
      const script = await makeFaultingHelperScript(fixture, helper);

      const result = runBackup(fixture.env, script);
      const schedulerOutput = `${result.stdout}\n${result.stderr}`;

      assert.notEqual(result.status, 0, result.stderr);
      assert.match(result.stderr, genericFailure);
      assert.doesNotMatch(schedulerOutput, new RegExp(configuredOutputPathSentinel));
    });
  }
});

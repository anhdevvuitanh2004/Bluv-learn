import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { validateComposeImageReferences } from '../scripts/compose-image-refs.mjs';

const variables = ['POSTGRES_IMAGE', 'REDIS_IMAGE', 'MIGRATION_IMAGE', 'APP_IMAGE', 'CADDY_IMAGE'];
const digest = 'a'.repeat(64);
const validReferences = {
  POSTGRES_IMAGE: `postgres:18.7@sha256:${digest}`,
  REDIS_IMAGE: `docker.io/library/redis:8.12.2@sha256:${digest}`,
  MIGRATION_IMAGE: `ghcr.io/bluv/learn-migration:20261210@sha256:${digest}`,
  APP_IMAGE: `ghcr.io/bluv/learn-app:20261210@sha256:${digest}`,
  CADDY_IMAGE: `caddy:2.11.9@sha256:${digest}`,
};

async function withEnvironment(values, callback) {
  const previous = new Map(variables.map((key) => [key, process.env[key]]));
  for (const key of variables) {
    if (Object.hasOwn(values, key)) process.env[key] = values[key];
    else delete process.env[key];
  }
  try {
    await callback();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('accepts all five immutable digest-pinned image references', async () => {
  await withEnvironment(validReferences, async () => {
    assert.deepEqual(await validateComposeImageReferences(), []);
  });
});

test('rejects each missing service image reference', async () => {
  for (const key of variables) {
    const values = { ...validReferences };
    delete values[key];
    await withEnvironment(values, async () => {
      assert.deepEqual(await validateComposeImageReferences(), [`${key} is missing`]);
    });
  }
});

test('rejects tag-only references for every service', async () => {
  for (const key of variables) {
    await withEnvironment({ ...validReferences, [key]: 'example/image:stable' }, async () => {
      assert.deepEqual(await validateComposeImageReferences(), [
        `${key} must be a lowercase image:tag@sha256:<64-hex-digest> reference`,
      ]);
    });
  }
});

test('rejects malformed names, tags, algorithms, and digests', async () => {
  const malformedReferences = [
    'UPPER/image:1@sha256:' + digest,
    'example/image:@sha256:' + digest,
    'example/image:1@sha512:' + digest,
    'example/image:1@sha256:' + 'g'.repeat(64),
    'example/image:1@sha256:' + 'a'.repeat(63),
  ];
  for (const key of variables) {
    for (const reference of malformedReferences) {
      await withEnvironment({ ...validReferences, [key]: reference }, async () => {
        assert.deepEqual(await validateComposeImageReferences(), [
          `${key} must be a lowercase image:tag@sha256:<64-hex-digest> reference`,
        ]);
      });
    }
  }
});

test('reads literal references from a Compose env file', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'compose-image-refs-'));
  const file = path.join(directory, 'compose.env');
  try {
    await writeFile(file, variables.map((key) => `${key}=${validReferences[key]}`).join('\n'));
    await withEnvironment({}, async () => {
      assert.deepEqual(await validateComposeImageReferences(file), []);
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Compose wrapper rejects invalid refs without invoking Docker', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'compose-wrapper-'));
  const capture = path.join(directory, 'docker-args');
  const docker = path.join(directory, 'docker');
  try {
    await writeFile(docker, '#!/bin/sh\nprintf "%s\\n" "$@" > "$CAPTURE"\n');
    await chmod(docker, 0o755);
    const result = spawnSync(process.execPath, ['scripts/compose.mjs', '--', 'up', 'app'], {
      cwd: process.cwd(),
      env: { ...process.env, ...validReferences, APP_IMAGE: 'example/app:mutable', PATH: directory, CAPTURE: capture },
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /APP_IMAGE must be/);
    await assert.rejects(readFile(capture));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Compose wrapper rejects multiple env files without invoking Docker', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'compose-wrapper-'));
  const capture = path.join(directory, 'docker-args');
  const docker = path.join(directory, 'docker');
  try {
    await writeFile(docker, '#!/bin/sh\nprintf "%s\\n" "$@" > "$CAPTURE"\n');
    await chmod(docker, 0o755);
    const result = spawnSync(
      process.execPath,
      ['scripts/compose.mjs', '--', '--env-file', 'first.env', '--env-file', 'second.env', 'up'],
      {
        cwd: process.cwd(),
        env: { ...process.env, ...validReferences, PATH: directory, CAPTURE: capture },
        encoding: 'utf8',
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Use one --env-file/);
    await assert.rejects(readFile(capture));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Compose wrapper forwards arguments after successful preflight', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'compose-wrapper-'));
  const capture = path.join(directory, 'docker-args');
  const docker = path.join(directory, 'docker');
  const envFile = path.join(directory, 'compose.env');
  const args = [
    '--project-name',
    'synthetic-project',
    '--env-file',
    envFile,
    '--file',
    'docker-compose.yml',
    'up',
    '--detach',
    'app',
  ];
  try {
    await writeFile(docker, '#!/bin/sh\nprintf "%s\\n" "$@" > "$CAPTURE"\n');
    await chmod(docker, 0o755);
    await writeFile(envFile, variables.map((key) => `${key}=${validReferences[key]}`).join('\n'));
    const result = spawnSync(process.execPath, ['scripts/compose.mjs', '--', ...args], {
      cwd: process.cwd(),
      env: { ...process.env, PATH: directory, CAPTURE: capture },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual((await readFile(capture, 'utf8')).trim().split('\n'), ['compose', ...args]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

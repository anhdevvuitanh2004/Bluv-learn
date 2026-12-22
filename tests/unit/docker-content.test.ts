import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import {
  buildDockerImage,
  prepareDockerContent,
  readApprovedNodeImage,
  validateDockerBuildArgs,
} from '../../scripts/prepare-docker-content.mjs';

const temporaryRoots: string[] = [];

async function makeProject() {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'bluv-docker-content-'));
  temporaryRoots.push(root);
  const source = join(root, 'content/books');
  await mkdir(source, { recursive: true });
  return { root, source, generated: join(root, 'docker-content'), output: join(root, 'docker-content/books') };
}

async function copyValidationBook(
  project: { root: string; source: string },
  slug: string,
  status: 'draft' | 'published',
  lessonIdMapping: Record<string, string> = {},
) {
  const destination = join(project.source, slug);
  await cp(resolve('tests/fixtures/content/validation-book'), destination, { recursive: true });
  const manifestPath = join(destination, 'book.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as {
    slug: string;
    status: string;
    lessons: string[];
  };
  manifest.slug = slug;
  manifest.status = status;
  manifest.lessons = manifest.lessons.map((lessonId) => lessonIdMapping[lessonId] ?? lessonId);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  await writeFile(join(destination, 'en/roadmap.mdx'), '# Synthetic roadmap\n');
  for (const [previousId, nextId] of Object.entries(lessonIdMapping)) {
    for (const locale of ['en', 'vi']) {
      for (const [directory, extension] of [
        ['lessons', 'mdx'],
        ['quizzes', 'json'],
      ]) {
        await rename(
          join(destination, locale, directory, `${previousId}.${extension}`),
          join(destination, locale, directory, `${nextId}.${extension}`),
        );
      }
    }
  }
  if (Object.keys(lessonIdMapping).length > 0) {
    for (const file of await listFiles(destination)) {
      const path = join(destination, file);
      if (!/\.(?:mdx|json)$/.test(file)) continue;
      let contents = await readFile(path, 'utf8');
      for (const [previousId, nextId] of Object.entries(lessonIdMapping)) {
        contents = contents.replaceAll(previousId, nextId);
      }
      await writeFile(path, contents, 'utf8');
    }
  }
  if (status === 'published') {
    const parsed = JSON.parse(await readFile(manifestPath, 'utf8')) as { lessons: string[] };
    for (const lessonId of parsed.lessons) {
      const english = await readFile(join(destination, `en/lessons/${lessonId}.mdx`), 'utf8');
      const hash = createHash('sha256').update(english.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
      const translatedPath = join(destination, `vi/lessons/${lessonId}.mdx`);
      const translated = await readFile(translatedPath, 'utf8');
      await writeFile(translatedPath, translated.replace(/sourceHash: "[a-f0-9]{64}"/, `sourceHash: "${hash}"`));
    }
  }
  return destination;
}

async function listFiles(directory: string, base = directory): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path, base)));
    else files.push(relative(base, path).split('\\').join('/'));
  }
  return files.sort();
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('Docker content preparation', () => {
  it('allows only the exact Dockerfile Node digest and rejects other build arguments', async () => {
    const approvedNodeImage = await readApprovedNodeImage();
    const alternateDigest = approvedNodeImage.replace(/([a-f0-9])$/, (last) => (last === '0' ? '1' : '0'));
    expect(
      validateDockerBuildArgs(
        ['--build-arg', `NODE_IMAGE=${approvedNodeImage}`, '--tag', 'bluv-learn:ci'],
        approvedNodeImage,
      ),
    ).toBeUndefined();
    expect(
      validateDockerBuildArgs(
        [`--build-arg=NODE_IMAGE=${approvedNodeImage}`, '--tag=bluv-learn:ci'],
        approvedNodeImage,
      ),
    ).toBeUndefined();
    expect(() => validateDockerBuildArgs(['--build-arg', 'NODE_IMAGE=node:24.24.0'], approvedNodeImage)).toThrow(
      /exactly match the digest-pinned Dockerfile reference/,
    );
    expect(() => validateDockerBuildArgs(['--build-arg', `NODE_IMAGE=${alternateDigest}`], approvedNodeImage)).toThrow(
      /exactly match the digest-pinned Dockerfile reference/,
    );
    expect(() => validateDockerBuildArgs(['--build-arg', 'PNPM_VERSION=12.28.0'], approvedNodeImage)).toThrow(
      /Only the approved NODE_IMAGE build argument is allowed/,
    );
    expect(() => validateDockerBuildArgs(['--push'], approvedNodeImage)).toThrow(/Unsupported Docker build option/);
    expect(() => validateDockerBuildArgs(['--output=type=registry'], approvedNodeImage)).toThrow(
      /Unsupported Docker build option/,
    );
    expect(() =>
      validateDockerBuildArgs(['--build-context', 'published-content=./docker-content'], approvedNodeImage),
    ).toThrow(/reserved for validated generated content/);
  });

  it('allows only the application and migration Docker targets', async () => {
    const approvedNodeImage = await readApprovedNodeImage();

    expect(() => validateDockerBuildArgs(['--target', 'runner'], approvedNodeImage)).not.toThrow();
    expect(() => validateDockerBuildArgs(['--target=migration'], approvedNodeImage)).not.toThrow();
    expect(() => validateDockerBuildArgs(['--target', 'production'], approvedNodeImage)).toThrow(
      /Only the runner and migration Docker targets are supported/,
    );
    expect(() => validateDockerBuildArgs(['--target', 'runner', '--target', 'migration'], approvedNodeImage)).toThrow(
      /Docker target may be specified only once/,
    );
  });

  it('copies only fully validated published books and omits drafts with an exact inventory', async () => {
    const project = await makeProject();
    const published = await copyValidationBook(project, 'published-book', 'published');
    await copyValidationBook(project, 'draft-book', 'draft', {
      '01-introduction': '21-draft-introduction',
      '02-safe-queries': '22-draft-safe-queries',
    });
    await mkdir(project.generated, { recursive: true });
    await writeFile(join(project.generated, 'stale-manual-book.json'), 'must not enter the context');

    const result = await prepareDockerContent({ projectRoot: project.root, sourceHashWaivers: [] });

    expect(result.publishedBooks).toEqual(['published-book']);
    const inventory = await listFiles(project.output);
    const sourceInventory = await listFiles(published);
    expect(inventory).toEqual(sourceInventory.map((file) => `published-book/${file}`).sort());
    expect(await readdir(project.generated)).toEqual(['books']);
    expect(await readFile(join(project.output, 'published-book/book.json'), 'utf8')).toContain('"status": "published"');
    await expect(lstat(join(project.output, 'draft-book'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('validates all present draft files and removes stale output before failing closed', async () => {
    const project = await makeProject();
    await copyValidationBook(project, 'draft-book', 'draft');
    await mkdir(project.output, { recursive: true });
    await writeFile(join(project.output, 'stale.txt'), 'must be removed');
    await writeFile(join(project.source, 'draft-book/extra.txt'), 'unlisted');

    await expect(prepareDockerContent({ projectRoot: project.root, sourceHashWaivers: [] })).rejects.toThrow(
      /unlisted content file/,
    );
    await expect(lstat(project.generated)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects malformed published books instead of staging partial content', async () => {
    const project = await makeProject();
    const book = await copyValidationBook(project, 'broken-book', 'published');
    await writeFile(join(book, 'en/final-test.json'), '{bad json');

    await expect(prepareDockerContent({ projectRoot: project.root, sourceHashWaivers: [] })).rejects.toThrow(
      /invalid JSON/,
    );
    await expect(lstat(project.generated)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('removes the generated named context when the Docker build fails', async () => {
    const project = await makeProject();
    await cp(resolve('Dockerfile'), join(project.root, 'Dockerfile'));
    await copyValidationBook(project, 'published-book', 'published');

    await expect(
      buildDockerImage({
        projectRoot: project.root,
        runBuild: async (projectRoot: string, generatedRoot: string, args: string[]) => {
          expect(projectRoot).toBe(project.root);
          expect(generatedRoot).toBe(project.generated);
          expect(args).toEqual([]);
          expect(await readdir(generatedRoot)).toEqual(['books']);
          throw new Error('synthetic Docker build failure');
        },
      }),
    ).rejects.toThrow('synthetic Docker build failure');
    await expect(lstat(project.generated)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects symlinked book inputs and refuses to follow output symlinks', async () => {
    const project = await makeProject();
    const outside = join(project.root, 'outside');
    await mkdir(outside);
    await symlink(outside, join(project.source, 'linked-book'));

    await expect(prepareDockerContent({ projectRoot: project.root, sourceHashWaivers: [] })).rejects.toThrow(
      /symbolic link|symlink/i,
    );

    const secondProject = await makeProject();
    const target = join(secondProject.root, 'target');
    await mkdir(target);
    await mkdir(dirname(secondProject.output), { recursive: true });
    await symlink(target, secondProject.output);
    await expect(prepareDockerContent({ projectRoot: secondProject.root, sourceHashWaivers: [] })).rejects.toThrow(
      /symlink/i,
    );
    expect(await readdir(target)).toEqual([]);
  });

  it('rejects unexpected top-level entries and cleans stale output on validation failure', async () => {
    const project = await makeProject();
    await writeFile(join(project.source, 'unexpected.txt'), 'unexpected');
    await expect(prepareDockerContent({ projectRoot: project.root, sourceHashWaivers: [] })).rejects.toThrow(
      /book entry|directory/i,
    );
    await expect(lstat(project.generated)).rejects.toMatchObject({ code: 'ENOENT' });

    const copyProject = await makeProject();
    const book = await copyValidationBook(copyProject, 'published-book', 'published');
    const file = join(book, 'en/roadmap.mdx');
    await writeFile(file, '');
    await expect(prepareDockerContent({ projectRoot: copyProject.root, sourceHashWaivers: [] })).rejects.toThrow(
      /nonempty English roadmap/,
    );
    await expect(lstat(copyProject.generated)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

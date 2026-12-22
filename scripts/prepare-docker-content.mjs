import { spawn } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { loadDocumentedSourceHashWaivers, runContentValidation } from './content-validation.mjs';

function isWithin(root, target) {
  const pathFromRoot = relative(root, target);
  return (
    pathFromRoot === '' || (!pathFromRoot.startsWith(`..${sep}`) && pathFromRoot !== '..' && !isAbsolute(pathFromRoot))
  );
}

async function assertDirectoryPath(projectRoot, target, { allowMissing = false } = {}) {
  const absoluteTarget = resolve(target);
  if (!isWithin(projectRoot, absoluteTarget)) throw new Error(`${target}: path escapes the project root.`);
  let current = projectRoot;
  const components = relative(projectRoot, absoluteTarget).split(sep).filter(Boolean);
  for (const [index, component] of components.entries()) {
    current = join(current, component);
    let details;
    try {
      details = await lstat(current);
    } catch (error) {
      if (allowMissing && error.code === 'ENOENT') return false;
      throw new Error(`${current}: required directory is missing or unreadable.`);
    }
    if (details.isSymbolicLink()) throw new Error(`${current}: symlinked paths are not allowed.`);
    if (!details.isDirectory()) throw new Error(`${current}: expected a regular directory.`);
    if (index === components.length - 1) {
      const realTarget = await realpath(current);
      if (!isWithin(projectRoot, realTarget)) throw new Error(`${current}: resolved path escapes the project root.`);
    }
  }
  return true;
}

async function clearGeneratedContext(projectRoot) {
  const generatedRoot = join(projectRoot, 'docker-content');
  let details;
  try {
    details = await lstat(generatedRoot);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  if (details.isSymbolicLink()) {
    await rm(generatedRoot, { force: true });
    return;
  }
  await rm(generatedRoot, { recursive: true, force: true });
}

async function collectFiles(directory, base) {
  const files = [];
  async function visit(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      if (entry.name === '.' || entry.name === '..' || entry.name.includes('/') || entry.name.includes('\\'))
        throw new Error(`${join(current, entry.name)}: unsafe content path.`);
      const absolute = join(current, entry.name);
      const details = await lstat(absolute);
      if (details.isSymbolicLink()) throw new Error(`${absolute}: symbolic links are not allowed in book content.`);
      if (details.isDirectory()) await visit(absolute);
      else if (details.isFile()) files.push(relative(base, absolute).split(sep).join('/'));
      else throw new Error(`${absolute}: special filesystem entries are not allowed in book content.`);
    }
  }
  await visit(directory);
  return files.sort();
}

async function copyBook(source, destination) {
  const files = await collectFiles(source, source);
  await mkdir(destination, { recursive: true });
  for (const relativePath of files) {
    const from = join(source, ...relativePath.split('/'));
    const to = join(destination, ...relativePath.split('/'));
    const details = await lstat(from);
    if (!details.isFile() || details.isSymbolicLink()) throw new Error(`${from}: content changed during preparation.`);
    const contents = await readFile(from);
    await mkdir(dirname(to), { recursive: true });
    await writeFile(to, contents, { flag: 'wx', mode: details.mode & 0o777 });
  }
  const copiedFiles = await collectFiles(destination, destination);
  if (JSON.stringify(files) !== JSON.stringify(copiedFiles))
    throw new Error(`${source}: copied file inventory differs from source.`);
  return files;
}

async function selectPublishedBooks(sourceRoot, trustedRoot, sourceHashWaivers) {
  const validation = await runContentValidation(sourceRoot, { trustedRoot, sourceHashWaivers });
  if (validation.errors.length > 0) throw new Error(`Content validation failed:\n${validation.errors.join('\n')}`);

  const entries = (await readdir(sourceRoot, { withFileTypes: true })).sort((left, right) =>
    left.name.localeCompare(right.name),
  );
  const publishedBooks = [];
  const selectedBooks = [];
  for (const entry of entries) {
    if (entry.name === '.gitkeep') {
      const placeholder = await lstat(join(sourceRoot, entry.name));
      if (!placeholder.isFile() || placeholder.isSymbolicLink() || placeholder.size !== 0)
        throw new Error(`${join(sourceRoot, entry.name)}: only an empty regular .gitkeep placeholder is allowed.`);
      continue;
    }
    if (entry.isSymbolicLink()) throw new Error(`${join(sourceRoot, entry.name)}: symbolic links are not allowed.`);
    if (!entry.isDirectory() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.name))
      throw new Error(
        `${join(sourceRoot, entry.name)}: content root entries must be book directories with safe slugs.`,
      );
    const bookRoot = join(sourceRoot, entry.name);
    await assertDirectoryPath(trustedRoot, bookRoot);
    const manifest = JSON.parse(await readFile(join(bookRoot, 'book.json'), 'utf8'));
    if (manifest.slug !== entry.name) throw new Error(`${bookRoot}/book.json: slug must match its directory name.`);
    if (manifest.status !== 'published') continue;

    const publication = await runContentValidation(bookRoot, {
      trustedRoot,
      promote: true,
      sourceHashWaivers,
    });
    if (publication.errors.length > 0)
      throw new Error(`Published content validation failed for ${entry.name}:\n${publication.errors.join('\n')}`);
    publishedBooks.push(entry.name);
    selectedBooks.push({ name: entry.name, source: bookRoot });
  }
  return { publishedBooks, selectedBooks, warnings: validation.warnings };
}

async function stagePublishedBooks(outputRoot, generatedRoot, selectedBooks, trustedRoot, sourceHashWaivers) {
  try {
    await mkdir(generatedRoot, { recursive: true });
    await mkdir(outputRoot, { recursive: false });
    const stagedFiles = [];
    for (const book of selectedBooks) {
      const bookDestination = join(outputRoot, book.name);
      const copiedFiles = await copyBook(book.source, bookDestination);
      const stagedManifest = JSON.parse(await readFile(join(bookDestination, 'book.json'), 'utf8'));
      if (stagedManifest.slug !== book.name || stagedManifest.status !== 'published') {
        throw new Error(`${bookDestination}/book.json: staged book must remain published and match its directory.`);
      }
      const stagedValidation = await runContentValidation(bookDestination, {
        trustedRoot,
        promote: true,
        sourceHashWaivers,
      });
      if (stagedValidation.errors.length > 0)
        throw new Error(
          `Staged published content validation failed for ${book.name}:\n${stagedValidation.errors.join('\n')}`,
        );
      stagedFiles.push(...copiedFiles.map((file) => `${book.name}/${file}`));
    }
    const actualFiles = await collectFiles(outputRoot, outputRoot);
    const expectedFiles = stagedFiles.sort();
    if (
      JSON.stringify(expectedFiles.map((file) => `books/${file}`)) !==
      JSON.stringify(actualFiles.map((file) => `books/${file}`).sort())
    ) {
      throw new Error('Generated Docker content does not match the exact validated published-book inventory.');
    }
  } catch (error) {
    await rm(outputRoot, { recursive: true, force: true });
    throw error;
  }
}

export async function prepareDockerContent({ projectRoot = process.cwd(), sourceHashWaivers = [] } = {}) {
  const projectPath = resolve(projectRoot);
  const rootDetails = await lstat(projectPath);
  if (!rootDetails.isDirectory() || rootDetails.isSymbolicLink())
    throw new Error(`${projectPath}: project root must be a regular directory.`);
  const trustedRoot = await realpath(projectPath);
  const sourceRoot = join(trustedRoot, 'content/books');
  const generatedRoot = join(trustedRoot, 'docker-content');
  const outputRoot = join(generatedRoot, 'books');

  try {
    const generatedExists = await assertDirectoryPath(trustedRoot, generatedRoot, { allowMissing: true });
    if (generatedExists) await assertDirectoryPath(trustedRoot, outputRoot, { allowMissing: true });
    await clearGeneratedContext(trustedRoot);

    await assertDirectoryPath(trustedRoot, sourceRoot);
    const selection = await selectPublishedBooks(sourceRoot, trustedRoot, sourceHashWaivers);
    await stagePublishedBooks(outputRoot, generatedRoot, selection.selectedBooks, trustedRoot, sourceHashWaivers);
    const contextEntries = await readdir(generatedRoot);
    if (contextEntries.length !== 1 || contextEntries[0] !== 'books') {
      throw new Error('Generated Docker content context must contain only the validated books directory.');
    }
    return { publishedBooks: selection.publishedBooks, warnings: selection.warnings };
  } catch (error) {
    await clearGeneratedContext(trustedRoot);
    throw error;
  }
}

export async function readApprovedNodeImage(projectRoot = process.cwd()) {
  const dockerfile = await readFile(join(projectRoot, 'Dockerfile'), 'utf8');
  const declarations = [...dockerfile.matchAll(/^ARG NODE_IMAGE=(\S+)\s*$/gm)];
  const approvedNodeImage = declarations[0]?.[1];
  if (
    declarations.length !== 1 ||
    !/^node:24\.24\.0-bookworm-slim@sha256:[a-f0-9]{64}$/.test(approvedNodeImage ?? '')
  ) {
    throw new Error('Dockerfile must define exactly one digest-pinned Node 24.24.0 image reference.');
  }
  return approvedNodeImage;
}

export function validateDockerBuildArgs(args, approvedNodeImage) {
  if (!approvedNodeImage) throw new Error('Read the approved NODE_IMAGE from Dockerfile before validating build args.');

  let nodeImageArgumentSeen = false;
  let targetSeen = false;
  const validateBuildArg = (value) => {
    const separator = value.indexOf('=');
    if (separator < 1) throw new Error('Docker build arguments must use NAME=value form.');
    const name = value.slice(0, separator);
    const image = value.slice(separator + 1);
    if (name !== 'NODE_IMAGE') throw new Error('Only the approved NODE_IMAGE build argument is allowed.');
    if (nodeImageArgumentSeen) throw new Error('NODE_IMAGE may be overridden only once.');
    if (image !== approvedNodeImage) {
      throw new Error('NODE_IMAGE must exactly match the digest-pinned Dockerfile reference.');
    }
    nodeImageArgumentSeen = true;
  };

  const valueFlags = new Set(['--tag', '-t']);
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--file' || argument === '-f' || argument.startsWith('--file=') || /^-f.+/.test(argument)) {
      throw new Error('The supported Docker build command does not allow overriding the Dockerfile.');
    }
    if (argument === '--build-context' || argument.startsWith('--build-context=')) {
      const value = argument === '--build-context' ? args[index + 1] : argument.slice('--build-context='.length);
      if (argument === '--build-context') index += 1;
      if (!value || value.startsWith('-')) throw new Error('A Docker named build context requires a value.');
      if (value.startsWith('published-content=')) {
        throw new Error('The published-content named context is reserved for validated generated content.');
      }
      throw new Error('The supported Docker build command does not allow overriding named contexts.');
    }
    if (argument === '--build-arg') {
      const value = args[index + 1];
      if (!value || value.startsWith('-')) throw new Error('--build-arg requires a value.');
      validateBuildArg(value);
      index += 1;
      continue;
    }
    if (argument === '--target' || argument.startsWith('--target=')) {
      const value = argument === '--target' ? args[index + 1] : argument.slice('--target='.length);
      if (argument === '--target') {
        if (!value || value.startsWith('-')) throw new Error('--target requires a value');
        index += 1;
      }
      if (!['runner', 'migration'].includes(value))
        throw new Error('Only the runner and migration Docker targets are supported.');
      if (targetSeen) throw new Error('Docker target may be specified only once.');
      targetSeen = true;
      continue;
    }
    if (valueFlags.has(argument)) {
      const value = args[index + 1];
      if (!value || value.startsWith('-')) throw new Error(`${argument} requires a value.`);
      index += 1;
      continue;
    }
    if (argument.startsWith('--build-arg=')) {
      validateBuildArg(argument.slice('--build-arg='.length));
      continue;
    }
    if (argument.startsWith('--tag=') || /^-t.+/.test(argument)) continue;
    throw new Error(`Unsupported Docker build option: ${argument}`);
  }
}

function runDockerBuild(projectRoot, generatedRoot, args, approvedNodeImage) {
  validateDockerBuildArgs(args, approvedNodeImage);
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['build', ...args, '--build-context', `published-content=${generatedRoot}`, '.'], {
      cwd: projectRoot,
      stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Docker build failed${signal ? ` after signal ${signal}` : ` with exit code ${code}`}.`));
    });
  });
}

export async function buildDockerImage({
  projectRoot = process.cwd(),
  sourceHashWaivers,
  dockerArgs = [],
  runBuild = runDockerBuild,
} = {}) {
  const projectPath = resolve(projectRoot);
  const rootDetails = await lstat(projectPath);
  if (!rootDetails.isDirectory() || rootDetails.isSymbolicLink())
    throw new Error(`${projectPath}: project root must be a regular directory.`);
  const trustedRoot = await realpath(projectPath);
  const generatedRoot = join(trustedRoot, 'docker-content');
  try {
    const approvedNodeImage = await readApprovedNodeImage(trustedRoot);
    validateDockerBuildArgs(dockerArgs, approvedNodeImage);
    const effectiveWaivers = sourceHashWaivers ?? (await loadDocumentedSourceHashWaivers());
    const result = await prepareDockerContent({ projectRoot: trustedRoot, sourceHashWaivers: effectiveWaivers });
    await runBuild(trustedRoot, generatedRoot, dockerArgs, approvedNodeImage);
    return result;
  } finally {
    await clearGeneratedContext(trustedRoot);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const shouldBuild = args[0] === '--build';
  const dockerArgs = shouldBuild ? args.slice(1) : args;
  const projectRoot = process.cwd();
  try {
    const result = shouldBuild
      ? await buildDockerImage({ projectRoot, dockerArgs })
      : await prepareDockerContent({
          projectRoot,
          sourceHashWaivers: await loadDocumentedSourceHashWaivers(),
        });
    for (const warning of result.warnings) process.stderr.write(`warning: ${warning}\n`);
    process.stdout.write(
      `Docker content prepared: ${result.publishedBooks.length} published book(s), ${result.warnings.length} stale sourceHash warning(s).\n`,
    );
  } catch (error) {
    process.stderr.write(`Docker content preparation or image build failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

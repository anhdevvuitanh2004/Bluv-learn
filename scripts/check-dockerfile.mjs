import { readFile } from 'node:fs/promises';

function findStages(lines) {
  const stages = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (/^\s*FROM\b/i.test(lines[index])) {
      const name = lines[index].match(/\s+AS\s+([^\s#]+)/i)?.[1]?.toLowerCase() ?? null;
      stages.push({ start: index, name });
    }
  }
  return stages;
}

function validateRuntimeUsers(stages, lines, errors) {
  const stageUser = (stage) => {
    const stageIndex = stages.indexOf(stage);
    const nextStageStart = stages[stageIndex + 1]?.start ?? lines.length;
    let user = null;
    for (const line of lines.slice(stage.start + 1, nextStageStart)) {
      const match = line.match(/^\s*USER\s+([^\s#]+)/i);
      if (match) user = match[1];
    }
    return user;
  };
  const isNonRoot = (user) => {
    if (!user) return false;
    const userName = user.split(':')[0].toLowerCase();
    return userName !== 'root' && userName !== '0';
  };

  const finalStage = stages.at(-1);
  const finalUser = stageUser(finalStage);
  if (!finalUser) errors.push('The final runtime stage must set an explicit USER.');
  else if (!isNonRoot(finalUser)) errors.push('The final runtime stage must use a non-root runtime user.');

  const migrationStage = stages.find((stage) => stage.name === 'migration');
  if (!migrationStage) {
    errors.push('Dockerfile must define a migration runtime stage.');
  } else {
    const migrationUser = stageUser(migrationStage);
    if (!migrationUser) errors.push('The migration runtime stage must set an explicit USER.');
    else if (!isNonRoot(migrationUser)) errors.push('The migration runtime stage must use a non-root runtime user.');

    const migrationStart = stages.indexOf(migrationStage);
    const migrationEnd = stages[migrationStart + 1]?.start ?? lines.length;
    const migrationLines = lines.slice(migrationStart + 1, migrationEnd);
    for (const moduleName of ['content', 'identity', 'learning', 'quiz', 'certificates']) {
      const schemaPath = `src/modules/${moduleName}/infrastructure/schema.ts`;
      const copyPattern = new RegExp(
        `^\\s*COPY\\s+--chown=node:node\\s+${schemaPath.replaceAll('/', '\\/')}\\s+\\./${schemaPath.replaceAll('/', '\\/')}\\s*$`,
        'i',
      );
      if (!migrationLines.some((line) => copyPattern.test(line))) {
        errors.push(`Migration stage must copy ${schemaPath} because Drizzle config loads it.`);
      }
    }
  }
}

function validateBuildContent(stages, lines, errors) {
  const fallbackContext = stages.find((stage) => stage.name === 'published-content');
  if (!fallbackContext || !/^\s*FROM\s+scratch\s+AS\s+published-content\s*$/i.test(lines[fallbackContext.start])) {
    errors.push(
      'Dockerfile must define an empty published-content fallback stage so a missing named context fails closed.',
    );
  }

  const buildStage = stages.find((stage) => stage.name === 'build');
  if (!buildStage) {
    errors.push('Dockerfile must define a build stage for validated Docker content.');
  } else {
    const start = buildStage.start;
    const end = stages[stages.indexOf(buildStage) + 1]?.start ?? lines.length;
    const buildLines = lines.slice(start, end);
    const rawCopyIndex = buildLines.findIndex((line) => /^\s*COPY\s+\.\s+\.\s*$/i.test(line));
    const contentCopyIndex = buildLines.findIndex((line) =>
      /^\s*COPY\s+--from=published-content\s+\/books\s+\.\/content\/books\s*$/i.test(line),
    );
    const buildCommandIndex = buildLines.findIndex((line) => /^\s*RUN\s+pnpm\s+build\s*$/i.test(line));
    if (rawCopyIndex < 0 || contentCopyIndex <= rawCopyIndex || buildCommandIndex <= contentCopyIndex) {
      errors.push(
        'The build stage must copy books from the required published-content context to ./content/books after source and before pnpm build.',
      );
    }
    if (
      buildLines.some((line) =>
        /^\s*COPY\s+(?:--from=[^\s]+\s+)?(?:docker-content\/|content\/books(?:\/|\s))/i.test(line),
      )
    ) {
      errors.push('The build stage must not copy content from the repository Docker or raw books paths.');
    }
  }
}

function validateRunnerContent(stages, lines, errors) {
  const finalStage = stages.at(-1);
  const runnerStage = stages.find((stage) => stage.name === 'runner');
  if (!runnerStage || runnerStage !== finalStage) {
    errors.push('The final runtime stage must be named runner.');
  } else {
    const runnerLines = lines.slice(runnerStage.start);
    const standaloneIndex = runnerLines.findIndex((line) =>
      /COPY\s+--from=build\s+.*\/app\/\.next\/standalone\s+\.\//i.test(line),
    );
    const cleanupIndex = runnerLines.findIndex((line) => /^\s*RUN\s+rm\s+-rf\s+\/app\/content\/books\s*$/i.test(line));
    const publishedCopy = runnerLines.findIndex((line) =>
      /^\s*COPY\s+--from=published-content\s+--chown=node:node\s+\/books\s+\.\/content\/books\s*$/i.test(line),
    );
    if (standaloneIndex < 0 || cleanupIndex <= standaloneIndex || publishedCopy <= cleanupIndex) {
      errors.push(
        'The runner must discard standalone content copies, then copy only books from the required published-content context.',
      );
    }
    if (
      runnerLines.some((line) =>
        /^\s*COPY\s+--from=build\s+.*\/app\/(?:content\/books|docker-content)\s+.*$/i.test(line),
      )
    ) {
      errors.push('The runner must not copy book content from the build stage.');
    }
  }
}

export function validateDockerfile(source) {
  const lines = source.split(/\r?\n/);
  const stages = findStages(lines);
  if (stages.length === 0) return ['Dockerfile must define a final runtime stage.'];

  const errors = [];
  validateRuntimeUsers(stages, lines, errors);
  validateBuildContent(stages, lines, errors);
  validateRunnerContent(stages, lines, errors);

  if (!/^ARG NODE_IMAGE=node:24\.24\.0-bookworm-slim@sha256:[a-f0-9]{64}$/m.test(source)) {
    errors.push('Dockerfile must preserve the approved digest-pinned Node 24.24.0 image.');
  }
  return errors;
}

export function validateDockerignore(source) {
  const lines = source.split(/\r?\n/).map((line) => line.trim());
  const rules = new Set(lines);
  const required = ['content', 'docker-content'];
  const errors = required.filter((rule) => !rules.has(rule)).map((rule) => `Docker ignore rules must include ${rule}.`);
  const allowedExceptions = new Set(['!.env.example']);
  for (const exception of lines.filter((line) => line.startsWith('!') && !allowedExceptions.has(line))) {
    errors.push(`Docker ignore exception ${exception} is not allowed.`);
  }
  return errors;
}

export function validateDockerBuildCommand(packageSource, workflow) {
  const errors = [];
  let packageJson;
  try {
    packageJson = JSON.parse(packageSource);
  } catch (error) {
    return [`package.json must be valid JSON to check the supported Docker build command: ${error.message}`];
  }
  if (packageJson.scripts?.['docker:build'] !== 'node scripts/prepare-docker-content.mjs --build') {
    errors.push('docker:build must use the validation-and-build wrapper.');
  }
  if (!/^\s*run:\s*pnpm docker:build\b/m.test(workflow)) {
    errors.push('CI must build the image through pnpm docker:build.');
  }
  if (/^\s*run:\s*docker build\b/m.test(workflow)) {
    errors.push('CI must not call docker build outside the approved wrapper.');
  }
  return errors;
}

async function main() {
  const [dockerfile, dockerignore, packageSource, workflow] = await Promise.all([
    readFile('Dockerfile', 'utf8'),
    readFile('.dockerignore', 'utf8'),
    readFile('package.json', 'utf8'),
    readFile('.github/workflows/ci.yml', 'utf8'),
  ]);
  const errors = [
    ...validateDockerfile(dockerfile),
    ...validateDockerignore(dockerignore),
    ...validateDockerBuildCommand(packageSource, workflow),
  ];
  if (errors.length > 0) {
    for (const error of errors) process.stderr.write(`error: ${error}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    'Dockerfile static check passed: pinned Node image, non-root migration/runtime users, fail-closed named content context, and validated CI wrapper.\n',
  );
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

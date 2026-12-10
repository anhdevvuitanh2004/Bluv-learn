import { readFile } from 'node:fs/promises';

export function validateDockerfile(source) {
  const lines = source.split(/\r?\n/);
  const stages = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (/^\s*FROM\b/i.test(lines[index])) {
      const name = lines[index].match(/\s+AS\s+([^\s#]+)/i)?.[1]?.toLowerCase() ?? null;
      stages.push({ start: index, name });
    }
  }
  if (stages.length === 0) return ['Dockerfile must define a final runtime stage.'];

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

  const errors = [];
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
  }
  return errors;
}

async function main() {
  const errors = validateDockerfile(await readFile('Dockerfile', 'utf8'));
  if (errors.length > 0) {
    for (const error of errors) process.stderr.write(`error: ${error}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write('Dockerfile static check passed: migration and final runtime stages set non-root USERs.\n');
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

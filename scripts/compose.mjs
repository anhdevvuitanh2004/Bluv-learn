import { spawn } from 'node:child_process';

import { validateComposeImageReferences } from './compose-image-refs.mjs';

function findEnvironmentFile(args) {
  const files = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--env-file') {
      const file = args[index + 1];
      if (!file || file.startsWith('-')) throw new Error('--env-file requires a path');
      files.push(file);
      index += 1;
    } else if (args[index].startsWith('--env-file=')) {
      const file = args[index].slice('--env-file='.length);
      if (!file) throw new Error('--env-file requires a path');
      files.push(file);
    }
  }
  if (files.length > 1) throw new Error('Use one --env-file so preflight and Compose resolve the same image values');
  return files[0];
}

async function main() {
  try {
    const args = process.argv.slice(2);
    if (args[0] === '--') args.shift();
    const errors = await validateComposeImageReferences(findEnvironmentFile(args));
    if (errors.length > 0) {
      for (const error of errors) console.error(`Compose image preflight: ${error}`);
      process.exitCode = 1;
      return;
    }

    const child = spawn('docker', ['compose', ...args], { stdio: 'inherit' });
    child.on('error', (error) => {
      console.error(`Compose command failed to start: ${error.message}`);
      process.exitCode = 1;
    });
    child.on('exit', (code, signal) => {
      if (signal) process.kill(process.pid, signal);
      else process.exitCode = code ?? 1;
    });
  } catch (error) {
    console.error(`Compose preflight failed: ${error.message}`);
    process.exitCode = 1;
  }
}

await main();

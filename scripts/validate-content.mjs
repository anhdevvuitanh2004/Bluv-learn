import { loadDocumentedSourceHashWaivers, runContentValidation } from './content-validation.mjs';

const target = process.argv[2] ?? 'content/books';
const result = await runContentValidation(target, {
  promote: process.argv.includes('--promote'),
  trustedRoot: process.cwd(),
  sourceHashWaivers: await loadDocumentedSourceHashWaivers(),
});
for (const warning of result.warnings) process.stderr.write(`warning: ${warning}\n`);
for (const error of result.errors) process.stderr.write(`error: ${error}\n`);
if (result.errors.length) process.exitCode = 1;
else process.stdout.write(`Content validation passed with ${result.warnings.length} stale sourceHash warning(s).\n`);

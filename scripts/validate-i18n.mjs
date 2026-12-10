import { validateCatalogs } from './i18n-validation.mjs';

const result = await validateCatalogs(process.argv[2] ?? 'messages');
for (const error of result.errors) process.stderr.write(`error: ${error}\n`);
if (result.errors.length) process.exitCode = 1;
else process.stdout.write('Catalog validation passed: en and vi keys match and all keys are used.\n');

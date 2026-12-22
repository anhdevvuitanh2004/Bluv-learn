import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const clientEntries = [
  'src/components/reader/search.ts',
  'src/components/reader/lesson-completion.tsx',
  'src/components/reader/guest-progress-panel.tsx',
  'src/components/reader/server-lesson-completion.tsx',
  'src/components/quiz/assessment-player.tsx',
];
const visited = new Set();
const forbiddenImports = [];

function resolveLocalImport(source, specifier) {
  const base = specifier.startsWith('@/')
    ? join('src', specifier.slice(2))
    : normalize(join(dirname(source), specifier));
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, join(base, 'index.ts')];
  return candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
}

function visit(source, chain) {
  if (visited.has(source)) return;
  visited.add(source);
  const content = readFileSync(source, 'utf8');
  const imports = content.matchAll(
    /\b(?:import|export)\s+(?!type\b)(?:[^'";]*?\s+from\s*)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/gs,
  );

  for (const match of imports) {
    const specifier = match[1] ?? match[2];
    const nextChain = [...chain, `${source} -> ${specifier}`];
    if (/^(?:node:)?(?:fs|path|os|child_process|worker_threads)(?:\/|$)/.test(specifier)) {
      forbiddenImports.push(nextChain.join('\n  '));
      continue;
    }
    const target = resolveLocalImport(source, specifier);
    if (target) visit(target, nextChain);
  }
}

for (const clientEntry of clientEntries) visit(clientEntry, []);

assert.equal(
  forbiddenImports.length,
  0,
  `Client dependency graph reaches a Node-only module:\n${forbiddenImports.join('\n')}`,
);

process.stdout.write(
  `Client bundle boundary passed: ${visited.size} modules reachable from ${clientEntries.length} client entries; no Node-only imports.\n`,
);

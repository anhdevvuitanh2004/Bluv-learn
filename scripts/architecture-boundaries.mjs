import { normalize, posix } from 'node:path';

const pureDomainPackages = new Set();

function packageName(specifier) {
  if (specifier.startsWith('@')) return specifier.split('/').slice(0, 2).join('/');
  return specifier.split('/')[0];
}

function resolveTarget(sourcePath, specifier) {
  if (specifier.startsWith('@/')) return normalize(`src/${specifier.slice(2)}`).replaceAll('\\', '/');
  if (!specifier.startsWith('.')) return specifier;
  return posix.normalize(posix.join(posix.dirname(sourcePath), specifier));
}

export function findArchitectureViolations(entries) {
  const violations = [];
  for (const [sourcePath, content] of entries) {
    const source = sourcePath.replaceAll('\\', '/');
    const moduleMatch = source.match(/^src\/modules\/([^/]+)\//);
    const publicModuleFacade = /^src\/modules\/[^/]+\/index\.ts$/.test(source);
    const domainFile = /^src\/modules\/[^/]+\/domain\//.test(source);
    const domainRoot = moduleMatch ? `src/modules/${moduleMatch[1]}/domain` : null;
    const imports = [...content.matchAll(/(?:from\s*|import\s*\(|require\s*\()\s*['"]([^'"]+)['"]/g)];
    for (const match of imports) {
      const specifier = match[1];
      const target = resolveTarget(source, specifier);
      if (domainFile) {
        const isRelativeImport = specifier.startsWith('.');
        const isProjectAlias = specifier.startsWith('@/') || specifier.startsWith('src/') || specifier.startsWith('/');
        const remainsInSameDomain =
          domainRoot !== null && (target === domainRoot || target.startsWith(`${domainRoot}/`));
        if (isRelativeImport && !remainsInSameDomain) {
          violations.push(`${source}: domain project import ${specifier} resolves outside its own domain directory.`);
        } else if (isProjectAlias) {
          violations.push(`${source}: domain project import ${specifier} must be a same-domain relative import.`);
        } else if (!isRelativeImport && !pureDomainPackages.has(packageName(specifier))) {
          violations.push(`${source}: domain dependency ${specifier} is not in the pure dependency allowlist.`);
        }
      }
      if (publicModuleFacade && /^(?:react(?:\/|$)|react-dom(?:\/|$)|@mdx-js\/mdx$|next(?:\/|$))/.test(specifier)) {
        violations.push(`${source}: public facade must expose command/query DTOs, not UI or framework output.`);
      }
      if (source.startsWith('src/app/') || source.startsWith('src/components/')) {
        if (/^src\/modules\/[^/]+\//.test(target) && !/^src\/modules\/[^/]+(?:\/index\.ts)?$/.test(target)) {
          violations.push(`${source}: import edge ${specifier} reaches a module internal.`);
        }
        if (/^src\/shared\//.test(target) && target !== 'src/shared/index.ts')
          violations.push(`${source}: import edge ${specifier} reaches a shared internal.`);
        if (/^src\/i18n\//.test(target) && target !== 'src/i18n/index.ts')
          violations.push(`${source}: import edge ${specifier} reaches an i18n internal.`);
      }
      if (moduleMatch && /^src\/modules\/([^/]+)\//.test(target)) {
        const targetModule = target.match(/^src\/modules\/([^/]+)\//)?.[1];
        if (targetModule !== moduleMatch[1] && !/^src\/modules\/[^/]+\/index\.ts$/.test(target)) {
          violations.push(`${source}: import edge ${specifier} reaches another module internal.`);
        }
      }
      if (/^src\/modules\/[^/]+\/application\//.test(source) && /^src\/modules\/[^/]+\/infrastructure\//.test(target)) {
        violations.push(`${source}: application import edge ${specifier} reaches infrastructure.`);
      }
      if (
        domainFile &&
        (/^src\/modules\/[^/]+\/infrastructure\//.test(target) || /^(?:next|drizzle-orm|pg|redis)(?:\/|$)/.test(target))
      ) {
        violations.push(`${source}: domain import edge ${specifier} reaches infrastructure, database, or Next.js.`);
      }
      if (domainFile && /^src\/(?:platform|shared)\//.test(target)) {
        violations.push(`${source}: domain project import ${specifier} resolves to forbidden ${target}.`);
      }
      if (domainFile && /^(?:node:)?fs(?:\/.*)?$/.test(specifier)) {
        violations.push(`${source}: domain filesystem access via import ${specifier} is forbidden.`);
      }
      if (
        domainFile &&
        /^(?:node:)?(?:http|https|net|tls|dgram|dns)(?:\/.*)?$|^(?:undici|axios|got|node-fetch|ws)$/.test(specifier)
      ) {
        violations.push(`${source}: domain network access via import ${specifier} is forbidden.`);
      }
      if (source.startsWith('src/components/')) {
        if (/^src\/modules\/[^/]+\//.test(target) && !/^src\/modules\/[^/]+(?:\/index\.ts)?$/.test(target)) {
          violations.push(`${source}: presentation import edge ${specifier} reaches a module internal.`);
        }
        if (/^src\/shared\//.test(target) && target !== 'src/shared/index.ts')
          violations.push(`${source}: presentation import edge ${specifier} reaches a shared internal.`);
        if (/^src\/i18n\//.test(target) && target !== 'src/i18n/index.ts')
          violations.push(`${source}: presentation import edge ${specifier} reaches an i18n internal.`);
      }
      if (
        moduleMatch &&
        moduleMatch[1] !== 'content' &&
        (target.includes('modules/content/infrastructure/schema') ||
          /\b(?:from|into|update|join)\s+(?:public\.)?(?:books|book_translations)\b/i.test(specifier))
      ) {
        violations.push(`${source}: table access edge ${specifier} violates content table ownership.`);
      }
    }
    if (publicModuleFacade && /\b(?:ReactNode|JSX\.Element|renderToStaticMarkup|renderApprovedMdx)\b/.test(content)) {
      violations.push(`${source}: public facade must expose command/query DTOs, not rendered markup.`);
    }
    if (
      domainFile &&
      /\b(?:Deno\s*\.\s*(?:readFile|readTextFile|writeFile|writeTextFile|open|readDir|stat|lstat|realPath|remove|rename|mkdir)|Bun\s*\.\s*(?:file|write))\s*\(/.test(
        content,
      )
    ) {
      violations.push(`${source}: domain filesystem access through a runtime API is forbidden.`);
    }
    if (
      domainFile &&
      /\b(?:process|globalThis\s*\.\s*process)\s*(?:\?\.)?\s*\.\s*env\b|\b(?:Deno|Bun)\s*(?:\?\.)?\s*\.\s*env\b|\bimport\s*\.\s*meta\s*\.\s*env\b/.test(
        content,
      )
    ) {
      violations.push(`${source}: domain direct environment access is forbidden.`);
    }
    if (domainFile && /\b(?:globalThis\s*\.\s*)?fetch\s*\(|\bnew\s+(?:WebSocket|XMLHttpRequest)\b/.test(content)) {
      violations.push(`${source}: domain network access through a runtime API is forbidden.`);
    }
    if (source.startsWith('src/shared/') && /\b(?:Response\s*\.\s*json|new\s+Response)\b/.test(content)) {
      violations.push(`${source}: shared code must not serialize HTTP responses.`);
    }
    const queryMatches = content.matchAll(
      /\b(?:from|insert\s+into|update|join)\s+(?:public\.)?(books|book_translations)\b/gi,
    );
    for (const match of queryMatches) {
      if (!source.startsWith('src/modules/content/infrastructure/')) {
        violations.push(`${source}: query edge ${match[0]} accesses content-owned table ${match[1]}.`);
      }
    }
    const drizzleMatches = content.matchAll(/\.from\(\s*['"](?:public\.)?(books|book_translations)['"]\s*\)/gi);
    for (const match of drizzleMatches) {
      if (!source.startsWith('src/modules/content/infrastructure/')) {
        violations.push(`${source}: query edge .from('${match[1]}') accesses content-owned table ${match[1]}.`);
      }
    }
  }
  return violations;
}

const pureDomainPackages = [];
const moduleNames = ['content', 'learning', 'quiz', 'certificates', 'identity', 'leaderboard', 'forum', 'feedback'];
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const domainImportRules = moduleNames.map((moduleName) => {
  const escapedModuleName = escapeRegExp(moduleName);
  const domainAllowedTargets = [
    `^src/modules/${escapedModuleName}/domain/`,
    ...pureDomainPackages.map((name) => `^${escapeRegExp(name)}(?:/|$)`),
  ].join('|');
  return {
    name: `domain-${moduleName}-pure-dependency-allowlist`,
    severity: 'error',
    from: { path: `^src/modules/${escapedModuleName}/domain/` },
    to: { path: `^(?!(?:${domainAllowedTargets})).*$` },
  };
});

module.exports = {
  forbidden: [
    {
      name: 'app-module-public-api-only',
      severity: 'error',
      from: { path: '^src/app/' },
      to: { path: '^src/modules/(?![^/]+/index\\.ts$)' },
    },
    {
      name: 'app-shared-public-api-only',
      severity: 'error',
      from: { path: '^src/app/' },
      to: { path: '^src/shared/(?!index\\.ts$)' },
    },
    {
      name: 'app-i18n-public-api-only',
      severity: 'error',
      from: { path: '^src/app/' },
      to: { path: '^src/i18n/(?!index\\.ts$)' },
    },
    {
      name: 'presentation-components-use-module-public-api',
      severity: 'error',
      from: { path: '^src/components/' },
      to: { path: '^src/modules/(?![^/]+/index\\.ts$)(?!content/client\\.ts$)(?!learning/client\\.ts$)' },
    },
    {
      name: 'presentation-components-use-shared-public-api',
      severity: 'error',
      from: { path: '^src/components/' },
      to: { path: '^src/shared/(?!index\\.ts$)' },
    },
    {
      name: 'presentation-components-use-i18n-public-api',
      severity: 'error',
      from: { path: '^src/components/' },
      to: { path: '^src/i18n/(?!index\\.ts$)' },
    },
    {
      name: 'domain-no-infrastructure-or-framework',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/domain/' },
      to: {
        path: '(^src/(app|platform|shared|i18n)/|^src/modules/[^/]+/(index\\.ts$|client\\.ts$|application/|infrastructure/|schemas(?:\\.ts$|/))|^next($|/)|^drizzle-orm($|/)|^pg$|^redis$|^(node:)?fs(/|$)|^(node:)?(http|https|net|tls|dgram|dns)(/|$)|^(undici|axios|got|node-fetch|ws)$)',
      },
    },
    ...domainImportRules,
    {
      name: 'application-no-infrastructure-imports',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/application/' },
      to: { path: '^src/modules/[^/]+/infrastructure/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.json'] },
  },
};

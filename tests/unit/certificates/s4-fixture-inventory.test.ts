import { describe, expect, it } from 'vitest';
import {
  s3QuizApplicationAllowlist,
  s3QuizGeneratedDependencyAllowlist,
  s4CertificateApplicationAllowlist,
  s4CertificateMigrationAllowlist,
  s4CertificateSourceAllowlist,
} from '../../../scripts/s1-preview-inventory.mjs';

describe('S4 certificate fixture inventory', () => {
  it('extends the isolated S3 fixture with only certificate routes, sources, and additive migrations', () => {
    expect(s4CertificateApplicationAllowlist).toEqual(
      expect.arrayContaining(
        s3QuizApplicationAllowlist.filter((path) => !s3QuizGeneratedDependencyAllowlist.includes(path)),
      ),
    );
    expect(s4CertificateApplicationAllowlist).toEqual(expect.arrayContaining(s4CertificateSourceAllowlist));
    expect(s4CertificateApplicationAllowlist).toEqual(expect.arrayContaining(s4CertificateMigrationAllowlist));
    expect(new Set(s4CertificateApplicationAllowlist).size).toBe(s4CertificateApplicationAllowlist.length);
    expect(s4CertificateApplicationAllowlist.some((path) => path.startsWith('content/books/database/'))).toBe(false);
    expect(s4CertificateApplicationAllowlist.some((path) => path === '.env' || path.startsWith('.env.'))).toBe(false);
    expect(s4CertificateSourceAllowlist).toContain('src/app/[locale]/verify/[code]/page.tsx');
    expect(s4CertificateSourceAllowlist).toEqual(
      expect.arrayContaining([
        'src/app/[locale]/privacy/page.tsx',
        'src/app/[locale]/terms/page.tsx',
        'src/app/[locale]/about/page.tsx',
        'src/components/policies/policy-navigation.tsx',
        'src/components/policies/policy-footer.tsx',
        'src/components/policies/policy-page.tsx',
        'src/components/policies/policy.module.css',
      ]),
    );
    expect(s4CertificateSourceAllowlist).toContain(
      'src/app/[locale]/api/certificates/[resourceId]/consent/withdraw/route.ts',
    );
    expect(s4CertificateSourceAllowlist).toContain('src/app/[locale]/api/certificates/[resourceId]/revoke/route.ts');
    expect(s4CertificateSourceAllowlist).toContain(
      'src/modules/certificates/infrastructure/public-verification-reader.ts',
    );
    expect(s4CertificateMigrationAllowlist).toEqual(
      expect.arrayContaining([
        'drizzle/0013_curvy_robbie_robertson.sql',
        'drizzle/0014_calm_chamber.sql',
        'drizzle/0015_windy_thunderball.sql',
        'drizzle/0017_mature_thunderbolt.sql',
        'drizzle/0018_s4_certificate_revocation.sql',
        'drizzle/meta/0017_snapshot.json',
        'drizzle/meta/0018_snapshot.json',
      ]),
    );
  });
});

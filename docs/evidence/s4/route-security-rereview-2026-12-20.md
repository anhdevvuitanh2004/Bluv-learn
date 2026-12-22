# S4 route-security clean-context rereview — 2026-12-20

The read-only rereview found no material issue with the path-scoped restrictive CSP for certificate SVG downloads, global CSP behavior on ordinary policy pages, or fixture reset of both the Better Auth and application rate-limit stores.

One Minor test-coverage gap remained: the EN/VI public verification pages can contain a consented display name and verification code, but their HTML responses were not explicitly asserted to use `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. The implementation already sets both headers. The browser test now captures each localized page response and asserts the headers for English and Vietnamese.

With Node.js 24.24.0 and pnpm 12.28.0, the final `pnpm test:e2e:s4-certificates` passed 10/10. The runner reported the app stopped and temporary PostgreSQL offline; its temporary root was absent afterward, and no listener remained on ports 3210–3215. The run emitted the already documented Next.js development `ECONNRESET`/aborted-request diagnostic during locale Flight navigation; console cleanliness is not claimed.

The independent rereview did not run tests, builds, servers, databases, or external authentication/email. No production data, credentials, or services were used. Human policy/legal/security and publication gates remain separate.

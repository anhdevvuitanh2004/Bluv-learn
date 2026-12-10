import { getRuntimeMode } from './env';

export function contentSecurityPolicy(nonce: string): string {
  const development = getRuntimeMode() === 'development';
  const scripts = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  const styles = ["'self'", `'nonce-${nonce}'`];
  if (development) {
    scripts.push("'unsafe-eval'");
    styles.push("'unsafe-inline'");
  }
  const directives = [
    "default-src 'self'",
    `script-src ${scripts.join(' ')}`,
    `style-src ${styles.join(' ')}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!development) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

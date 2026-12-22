export type RuntimeMode = 'development' | 'test' | 'production';

export type AuthSecurityPolicy = {
  secureCookies: boolean;
  ipAddressHeaders: string[];
  loopbackAddress: '127.0.0.1';
};

export function resolveAuthSecurityPolicy(baseURL: string, runtimeMode: RuntimeMode): AuthSecurityPolicy {
  const url = new URL(baseURL);
  const isHttps = url.protocol === 'https:';
  const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const isLocalHttp = url.protocol === 'http:' && isLocalHost;

  if (runtimeMode === 'production') {
    throw new Error('trusted_client_address_source_required');
  }
  if (!isLocalHost && isHttps) {
    throw new Error('trusted_client_address_source_required');
  }
  if (!isHttps && !isLocalHttp) {
    throw new Error('http_auth_url_must_use_localhost');
  }

  return {
    secureCookies: isHttps,
    ipAddressHeaders: ['x-real-ip'],
    loopbackAddress: '127.0.0.1',
  };
}

export function trustedClientAddressHeaders(source: HeadersInit, policy: AuthSecurityPolicy): Headers {
  const headers = new Headers(source);
  headers.delete('x-forwarded-for');
  headers.delete('forwarded');
  headers.set('x-real-ip', policy.loopbackAddress);
  return headers;
}

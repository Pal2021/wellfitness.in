// OAuth can use a same-site domain while existing REST calls keep their API URL.
export function resolveOAuthOrigin(configuredOrigin, apiBaseUrl, pageOrigin) {
  const value = configuredOrigin?.trim();
  const url = new URL(value || apiBaseUrl, pageOrigin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('OAuth requires an HTTPS origin.');
  }
  if (url.username || url.password || url.search || url.hash || (value && value !== url.origin)) {
    throw new Error('Configure the OAuth origin without a path or trailing slash.');
  }
  return url.origin;
}

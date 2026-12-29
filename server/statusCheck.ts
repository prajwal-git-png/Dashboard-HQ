import dns from 'node:dns/promises';
import net from 'node:net';

export const CHECK_TIMEOUT_MS = 6000;
export const MAX_REDIRECTS = 3;
export const MAX_BATCH_URLS = 20;

export interface StatusCheckResult {
  url: string;
  status: 'online' | 'degraded' | 'offline';
  httpCode: number;
  latencyMs: number;
  checkedAt: string;
  error?: string;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast & reserved
    return false;
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe80:')) return true; // link-local
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  return (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal' ||
    lower === 'metadata'
  );
}

export async function validatePublicUrl(rawUrl: string): Promise<URL> {
  if (typeof rawUrl !== 'string' || rawUrl.length < 8 || rawUrl.length > 500) {
    throw new Error('Invalid URL length');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed');
  }
  const hostname = parsed.hostname;
  if (!hostname || isBlockedHostname(hostname)) {
    throw new Error('Target host is not allowed');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Private or loopback addresses are not allowed');
    }
    return parsed;
  }

  const addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length) {
    throw new Error('Host could not be resolved');
  }
  for (const record of addresses) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Target resolves to a restricted address');
    }
  }
  return parsed;
}

export async function checkSingleUrl(rawUrl: string): Promise<StatusCheckResult> {
  const checkedAt = new Date().toISOString();
  const started = Date.now();
  let currentUrl: URL;

  try {
    currentUrl = await validatePublicUrl(rawUrl);
  } catch (err) {
    return {
      url: String(rawUrl || ''),
      status: 'offline',
      httpCode: 0,
      latencyMs: 0,
      checkedAt,
      error: err instanceof Error ? err.message : 'Invalid URL',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);

  try {
    let response: globalThis.Response | null = null;
    let redirects = 0;
    let target = currentUrl;

    while (redirects <= MAX_REDIRECTS) {
      response = await fetch(target.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Launchdeck-StatusCheck/1.0',
          Accept: '*/*',
        },
      });

      if (response.status === 405 || response.status === 501) {
        response = await fetch(target.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Launchdeck-StatusCheck/1.0',
            Accept: 'text/html,*/*',
          },
        });
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) break;
        const nextUrl = new URL(location, target);
        target = await validatePublicUrl(nextUrl.toString());
        redirects += 1;
        continue;
      }
      break;
    }

    const latencyMs = Math.min(60000, Math.max(1, Date.now() - started));
    const httpCode = response ? Math.min(599, Math.max(0, response.status)) : 0;

    let status: 'online' | 'degraded' | 'offline' = 'offline';
    if (httpCode >= 200 && httpCode < 400) {
      status = latencyMs > 2500 ? 'degraded' : 'online';
    } else if (httpCode === 401 || httpCode === 403 || httpCode === 429) {
      status = 'online';
    } else if (httpCode >= 500) {
      status = 'offline';
    } else if (httpCode >= 400) {
      status = 'degraded';
    }

    return {
      url: rawUrl,
      status,
      httpCode,
      latencyMs,
      checkedAt,
    };
  } catch (err) {
    const latencyMs = Math.min(60000, Math.max(0, Date.now() - started));
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      url: rawUrl,
      status: 'offline',
      httpCode: 0,
      latencyMs,
      checkedAt,
      error: isAbort ? 'Request timed out' : 'Unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBatchUrls(urls: unknown[]): Promise<StatusCheckResult[]> {
  const sanitized = urls
    .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    .slice(0, MAX_BATCH_URLS);

  return Promise.all(sanitized.map((u) => checkSingleUrl(u.trim())));
}

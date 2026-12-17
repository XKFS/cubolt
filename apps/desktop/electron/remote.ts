import type { RemoteText } from './shared';

/**
 * Fetch the raw HTML and CSS of a live page for the mockup cloner.
 *
 * The renderer is sandboxed and cannot reach arbitrary origins, so every
 * network read happens here. Only HTTP(S) is allowed; file, data and script
 * URLs are rejected before a request is made.
 */

export interface FetchRemoteOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
  userAgent?: string;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 Cubolt/0.1';

/** Accept bare domains, add https, and reject anything that is not HTTP(S). */
export function normalizeRemoteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Enter a website address.');

  let candidate = trimmed;
  if (/^[^/:]+:\d+(\/|$)/.test(candidate)) {
    candidate = `http://${candidate}`;
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    if (!/^https?:\/\//i.test(candidate)) {
      throw new Error('Only http:// and https:// websites can be cloned.');
    }
  } else {
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('That does not look like a valid website address.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http:// and https:// websites can be cloned.');
  }
  if (!url.hostname) throw new Error('That website address has no host name.');

  return url.toString();
}

export async function fetchRemoteText(rawUrl: string, options: FetchRemoteOptions = {}): Promise<RemoteText> {
  const requestedUrl = normalizeRemoteUrl(rawUrl);
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;

  let response: Response;
  try {
    response = await fetchImpl(requestedUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'user-agent': options.userAgent ?? DEFAULT_USER_AGENT,
        accept: 'text/html,application/xhtml+xml,text/css;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.8',
      },
    });
  } catch (error) {
    throw new Error(describeFetchError(error, requestedUrl));
  }

  if (!response.ok) {
    const suffix = response.statusText ? ` ${response.statusText}` : '';
    throw new Error(`The site responded with HTTP ${response.status}${suffix}.`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const { text, truncated } = await readLimited(response, maxBytes, charsetOf(contentType));
  return {
    requestedUrl,
    finalUrl: response.url || requestedUrl,
    contentType,
    content: text,
    truncated,
  };
}

function charsetOf(contentType: string): string | undefined {
  const match = /charset\s*=\s*"?([^";\s]+)"?/i.exec(contentType);
  return match?.[1]?.trim() || undefined;
}

async function readLimited(
  response: Response,
  maxBytes: number,
  charset?: string,
): Promise<{ text: string; truncated: boolean }> {
  const body = response.body;
  if (!body) {
    const text = await response.text();
    return { text, truncated: text.length > maxBytes };
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      if (total + value.byteLength > maxBytes) {
        const remaining = Math.max(0, maxBytes - total);
        if (remaining > 0) {
          chunks.push(value.subarray(0, remaining));
          total += remaining;
        }
        truncated = true;
        await reader.cancel().catch(() => undefined);
        break;
      }

      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  return { text: decode(concat(chunks, total), charset), truncated };
}

function decode(bytes: Uint8Array, charset?: string): string {
  if (charset) {
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      // Unknown charset label: fall through to UTF-8.
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function concat(chunks: Uint8Array[], total: number): Uint8Array {
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

function describeFetchError(error: unknown, url: string): string {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError' || /aborted/i.test(error.message)) {
      return `${hostOf(url)} took too long to respond.`;
    }
    if (/certificate|ssl|tls/i.test(error.message)) {
      return `${hostOf(url)} has an invalid TLS certificate.`;
    }
    if (/ENOTFOUND|getaddrinfo/i.test(error.message)) {
      return `${hostOf(url)} could not be found. Check the address and your connection.`;
    }
    if (/ECONNREFUSED/i.test(error.message)) {
      return `${hostOf(url)} refused the connection.`;
    }
    return `Could not reach ${hostOf(url)}: ${error.message}`;
  }
  return `Could not reach ${hostOf(url)}.`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

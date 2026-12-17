// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fetchRemoteText, normalizeRemoteUrl } from '../electron/remote';

describe('normalizeRemoteUrl', () => {
  it('accepts full URLs and bare hosts', () => {
    expect(normalizeRemoteUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(normalizeRemoteUrl('example.com/path')).toBe('https://example.com/path');
    expect(normalizeRemoteUrl('  example.com  ')).toBe('https://example.com/');
    expect(normalizeRemoteUrl('localhost:3000')).toBe('http://localhost:3000/');
  });

  it('rejects unsupported protocols and empty input', () => {
    expect(() => normalizeRemoteUrl('')).toThrow(/website address/i);
    expect(() => normalizeRemoteUrl('file:///etc/passwd')).toThrow(/http/i);
    expect(() => normalizeRemoteUrl('javascript:alert(1)')).toThrow(/http/i);
  });
});

describe('fetchRemoteText', () => {
  it('returns the final URL, content type and body', async () => {
    const fetchImpl = (async () =>
      new Response('<h1>Hello</h1>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })) as unknown as typeof fetch;

    const result = await fetchRemoteText('example.com', { fetchImpl });
    expect(result.requestedUrl).toBe('https://example.com/');
    expect(result.contentType).toContain('text/html');
    expect(result.content).toBe('<h1>Hello</h1>');
    expect(result.truncated).toBe(false);
  });

  it('decodes the declared charset', async () => {
    const body = new Uint8Array([0x63, 0x61, 0x66, 0xe9]); // "café" in windows-1252
    const fetchImpl = (async () =>
      new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=windows-1252' },
      })) as unknown as typeof fetch;

    const result = await fetchRemoteText('https://example.com', { fetchImpl });
    expect(result.content).toBe('café');
  });

  it('caps the downloaded body', async () => {
    const body = 'a'.repeat(200);
    const fetchImpl = (async () =>
      new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })) as unknown as typeof fetch;

    const result = await fetchRemoteText('https://example.com', { fetchImpl, maxBytes: 50 });
    expect(result.truncated).toBe(true);
    expect(result.content).toHaveLength(50);
  });

  it('reports HTTP failures', async () => {
    const fetchImpl = (async () =>
      new Response('nope', { status: 403, statusText: 'Forbidden' })) as unknown as typeof fetch;

    await expect(fetchRemoteText('https://example.com', { fetchImpl })).rejects.toThrow(/HTTP 403/i);
  });
});

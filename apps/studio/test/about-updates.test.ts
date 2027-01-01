import { describe, expect, it, vi } from 'vitest';
import {
  checkForUpdates,
  compareVersions,
  isNewerVersion,
  parseVersion,
} from '../src/about/updates';

function releaseResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

describe('version comparison', () => {
  it('parses loose semver tags with an optional v prefix', () => {
    expect(parseVersion('v0.2.0')).toEqual({ core: [0, 2, 0], prerelease: [] });
    expect(parseVersion('1.4.0-beta.2')).toEqual({
      core: [1, 4, 0],
      prerelease: ['beta', '2'],
    });
    expect(parseVersion('not-a-version')).toBeNull();
  });

  it('compares release and prerelease versions', () => {
    expect(isNewerVersion('0.3.0', '0.2.0')).toBe(true);
    expect(isNewerVersion('v0.3.0', '0.2.9')).toBe(true);
    expect(isNewerVersion('v0.2.0', '0.2.0')).toBe(false);
    expect(isNewerVersion('0.1.9', '0.2.0')).toBe(false);
    expect(isNewerVersion('0.3.0-beta.1', '0.3.0')).toBe(false);
    expect(isNewerVersion('0.3.0', '0.3.0-beta.1')).toBe(true);
    expect(isNewerVersion('0.3.0-beta.2', '0.3.0-beta.1')).toBe(true);
    expect(compareVersions('1.2.10', '1.2.9')).toBe(1);
    expect(isNewerVersion('nonsense', '0.2.0')).toBe(false);
  });
});

describe('checkForUpdates', () => {
  it('reports a newer GitHub release with release metadata', async () => {
    const fetchMock = vi.fn(async () =>
      releaseResponse({
        tag_name: 'v0.3.0',
        name: 'Cubolt 0.3.0',
        html_url: 'https://github.com/XKFS/cubolt/releases/tag/v0.3.0',
        body: 'New export formats and fixes.',
        published_at: '2026-12-30T10:00:00Z',
      }),
    );

    const result = await checkForUpdates('0.2.0', fetchMock as typeof fetch);

    expect(result).toMatchObject({
      status: 'update-available',
      currentVersion: '0.2.0',
      latestVersion: '0.3.0',
      releaseName: 'Cubolt 0.3.0',
      releaseUrl: 'https://github.com/XKFS/cubolt/releases/tag/v0.3.0',
      notes: 'New export formats and fixes.',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/XKFS/cubolt/releases/latest',
      expect.objectContaining({
        headers: { Accept: 'application/vnd.github+json' },
      }),
    );
  });

  it('reports up to date when the latest release is the current version', async () => {
    const fetchMock = vi.fn(async () =>
      releaseResponse({
        tag_name: 'v0.2.0',
        html_url: 'https://github.com/XKFS/cubolt/releases/tag/v0.2.0',
      }),
    );

    const result = await checkForUpdates('0.2.0', fetchMock as typeof fetch);
    expect(result).toEqual({
      status: 'up-to-date',
      currentVersion: '0.2.0',
      latestVersion: '0.2.0',
      releaseUrl: 'https://github.com/XKFS/cubolt/releases/tag/v0.2.0',
    });
  });

  it('treats a 404 as no published releases', async () => {
    const fetchMock = vi.fn(async () => releaseResponse({}, 404));
    const result = await checkForUpdates('0.2.0', fetchMock as typeof fetch);

    expect(result).toEqual({ status: 'no-releases', currentVersion: '0.2.0' });
  });

  it('surfaces rate limits and server errors', async () => {
    await expect(
      checkForUpdates('0.2.0', vi.fn(async () => releaseResponse({}, 403)) as typeof fetch),
    ).rejects.toThrow(/rate-limited/i);
    await expect(
      checkForUpdates('0.2.0', vi.fn(async () => releaseResponse({}, 500)) as typeof fetch),
    ).rejects.toThrow(/500/);
  });

  it('gives a friendly error when GitHub cannot be reached', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(checkForUpdates('0.2.0', fetchMock as typeof fetch)).rejects.toThrow(
      /Could not reach GitHub/,
    );
  });

  it('rejects malformed release payloads', async () => {
    await expect(
      checkForUpdates(
        '0.2.0',
        vi.fn(async () => releaseResponse({ name: 'Missing tag' })) as typeof fetch,
      ),
    ).rejects.toThrow(/version tag/i);
  });
});

import { CUBOLT_RELEASES_URL, CUBOLT_REPOSITORY } from './links';

const LATEST_RELEASE_URL = `https://api.github.com/repos/${CUBOLT_REPOSITORY}/releases/latest`;
const REQUEST_TIMEOUT_MS = 12_000;

export type UpdateCheckResult =
  | {
      status: 'update-available';
      currentVersion: string;
      latestVersion: string;
      releaseName: string;
      releaseUrl: string;
      publishedAt?: string;
      notes?: string;
    }
  | {
      status: 'up-to-date';
      currentVersion: string;
      latestVersion: string;
      releaseUrl: string;
    }
  | {
      status: 'no-releases';
      currentVersion: string;
    };

interface GitHubRelease {
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  body?: unknown;
  published_at?: unknown;
}

interface ParsedVersion {
  core: number[];
  prerelease: string[];
}

/** Parse a loose semver tag such as `v0.2.0` or `1.3.0-beta.2`. */
export function parseVersion(value: string): ParsedVersion | null {
  const clean = value.trim().replace(/^v/i, '').split('+')[0];
  const dash = clean.indexOf('-');
  const corePart = dash >= 0 ? clean.slice(0, dash) : clean;
  const prePart = dash >= 0 ? clean.slice(dash + 1) : '';

  if (!/^\d+(?:\.\d+){0,3}$/.test(corePart)) return null;

  return {
    core: corePart.split('.').map((part) => Number(part)),
    prerelease: prePart ? prePart.split('.') : [],
  };
}

/** Compare two version strings: positive when `a` is newer than `b`. */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return 0;

  const length = Math.max(left.core.length, right.core.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (left.core[index] ?? 0) - (right.core[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }

  if (!left.prerelease.length && !right.prerelease.length) return 0;
  if (!left.prerelease.length) return 1;
  if (!right.prerelease.length) return -1;

  const prereleaseLength = Math.max(left.prerelease.length, right.prerelease.length);
  for (let index = 0; index < prereleaseLength; index += 1) {
    const leftPart = left.prerelease[index];
    const rightPart = right.prerelease[index];
    if (leftPart === undefined) return -1;
    if (rightPart === undefined) return 1;
    if (leftPart === rightPart) continue;

    const leftNumeric = /^\d+$/.test(leftPart);
    const rightNumeric = /^\d+$/.test(rightPart);
    if (leftNumeric && rightNumeric) {
      const diff = Number(leftPart) - Number(rightPart);
      if (diff !== 0) return diff > 0 ? 1 : -1;
      continue;
    }
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
    return leftPart > rightPart ? 1 : -1;
  }

  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  if (!parseVersion(candidate) || !parseVersion(current)) return false;
  return compareVersions(candidate, current) > 0;
}

/** Ask GitHub for the latest published release and compare it with `currentVersion`. */
export async function checkForUpdates(
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateCheckResult> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    : undefined;

  let response: Response;
  try {
    response = await fetchImpl(LATEST_RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The update check timed out. Try again.');
    }
    throw new Error('Could not reach GitHub. Check your connection and try again.');
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }

  if (response.status === 404) {
    return { status: 'no-releases', currentVersion };
  }

  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw new Error('GitHub rate-limited the update check. Try again later.');
    }
    throw new Error(`GitHub returned ${response.status}. Try again later.`);
  }

  let release: GitHubRelease;
  try {
    release = (await response.json()) as GitHubRelease;
  } catch {
    throw new Error('GitHub returned an unexpected response. Try again later.');
  }

  const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : '';
  if (!tag) throw new Error('GitHub returned a release without a version tag.');

  const latestVersion = tag.replace(/^v/i, '');
  const releaseUrl =
    typeof release.html_url === 'string' && release.html_url
      ? release.html_url
      : CUBOLT_RELEASES_URL;
  const releaseName =
    typeof release.name === 'string' && release.name.trim()
      ? release.name.trim()
      : `Cubolt ${latestVersion}`;

  if (isNewerVersion(latestVersion, currentVersion)) {
    return {
      status: 'update-available',
      currentVersion,
      latestVersion,
      releaseName,
      releaseUrl,
      publishedAt:
        typeof release.published_at === 'string' && release.published_at
          ? release.published_at
          : undefined,
      notes: typeof release.body === 'string' ? release.body.trim() : undefined,
    };
  }

  return {
    status: 'up-to-date',
    currentVersion,
    latestVersion,
    releaseUrl,
  };
}

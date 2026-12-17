import { app, safeStorage } from 'electron';
import { blake3 } from '@noble/hashes/blake3';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  PUBLISH_ADAPTERS,
  defaultBranchName,
  defaultPublishValues,
  deployPathToFile,
  derivePreviewUrl,
  getPublishAdapter,
  isPublishAdapterId,
  joinSiteUrl,
  normalizeBranch,
  normalizePreviewPath,
  normalizePublishPath,
  readPath,
  sanitizePublishValues,
  validatePublishValues,
} from '@cubolt/publish';
import type {
  PublishAdapterId,
  PublishConfigInput,
  PublishConfigView,
  PublishFile,
  PublishProgress,
  PublishRequest,
  PublishResult,
} from './shared';

/**
 * Schema-driven publishing.
 *
 * The renderer chooses an adapter from `@cubolt/publish` and sends only the
 * values for that adapter. This module owns the network calls, token storage
 * and result shape. Tokens never reach the renderer: they are encrypted with
 * the OS keychain through Electron `safeStorage`.
 */

const CONFIG_VERSION = 2;

interface StoredAdapter {
  values: Record<string, string>;
  /** `enc:<base64>` when the OS keychain is available, `plain:<base64>` otherwise. */
  token?: string;
}

interface StoredConfig {
  version: number;
  adapter: PublishAdapterId;
  adapters: Record<string, StoredAdapter>;
}

const sessionTokens = new Map<string, string>();
let cached: StoredConfig | null = null;

function configPath(): string {
  return (
    process.env.CUBOLT_PUBLISH_CONFIG_PATH?.trim() ||
    path.join(app.getPath('userData'), 'publish.json')
  );
}

function emptyConfig(): StoredConfig {
  const adapters: Record<string, StoredAdapter> = {};
  for (const adapter of PUBLISH_ADAPTERS) {
    adapters[adapter.id] = { values: defaultPublishValues(adapter.id) };
  }
  return { version: CONFIG_VERSION, adapter: 'github-pr', adapters };
}

async function readConfig(): Promise<StoredConfig> {
  if (cached) return cached;

  try {
    const raw = await readFile(configPath(), 'utf8');
    cached = normalizeStored(JSON.parse(raw) as unknown);
  } catch {
    cached = emptyConfig();
  }
  return cached;
}

async function writeConfig(config: StoredConfig): Promise<void> {
  cached = config;
  await writeFile(configPath(), JSON.stringify(config, null, 2), 'utf8');
}

function normalizeStored(value: unknown): StoredConfig {
  const record =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const next = emptyConfig();

  next.adapter = isPublishAdapterId(record.adapter) ? record.adapter : 'github-pr';

  const storedAdapters =
    typeof record.adapters === 'object' && record.adapters !== null
      ? (record.adapters as Record<string, unknown>)
      : {};

  for (const adapter of PUBLISH_ADAPTERS) {
    const stored =
      typeof storedAdapters[adapter.id] === 'object' && storedAdapters[adapter.id] !== null
        ? (storedAdapters[adapter.id] as Record<string, unknown>)
        : {};
    const values =
      typeof stored.values === 'object' && stored.values !== null
        ? (stored.values as Record<string, unknown>)
        : {};

    next.adapters[adapter.id] = {
      values: {
        ...defaultPublishValues(adapter.id),
        ...sanitizePublishValues(adapter.id, values),
      },
      token: typeof stored.token === 'string' ? stored.token : undefined,
    };
  }

  // Migrate the original flat GitHub config (version 1).
  if (record.version !== CONFIG_VERSION) {
    const flat: Record<string, unknown> = {
      repo: record.repo,
      baseBranch: record.baseBranch,
      publishPath: record.publishPath,
      previewPath: record.previewPath,
      siteUrl: record.siteUrl,
      branchPrefix: record.branchPrefix,
    };
    const migrated = sanitizePublishValues('github-pr', flat);
    if (Object.keys(migrated).length) {
      next.adapters['github-pr'].values = {
        ...next.adapters['github-pr'].values,
        ...migrated,
      };
    }
    if (typeof record.token === 'string') {
      next.adapters['github-pr'].token = record.token;
    }
  }

  return next;
}

function decryptToken(stored: string | undefined): string | null {
  if (!stored) return null;
  const [kind, payload] = stored.split(':', 2);
  if (!payload) return null;

  try {
    if (kind === 'enc') {
      if (!safeStorage.isEncryptionAvailable()) return null;
      return safeStorage.decryptString(Buffer.from(payload, 'base64'));
    }
    if (kind === 'plain') {
      return Buffer.from(payload, 'base64').toString('utf8');
    }
  } catch {
    return null;
  }
  return null;
}

function encryptToken(token: string): string | null {
  if (!safeStorage.isEncryptionAvailable()) return null;
  return `enc:${safeStorage.encryptString(token).toString('base64')}`;
}

const ENV_TOKENS: Record<PublishAdapterId, string[]> = {
  'github-pr': ['CUBOLT_GITHUB_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN'],
  netlify: ['CUBOLT_NETLIFY_TOKEN', 'NETLIFY_AUTH_TOKEN'],
  vercel: ['CUBOLT_VERCEL_TOKEN', 'VERCEL_TOKEN'],
  'cloudflare-pages': ['CUBOLT_CLOUDFLARE_TOKEN', 'CLOUDFLARE_API_TOKEN', 'CF_API_TOKEN'],
  http: ['CUBOLT_HTTP_TOKEN', 'CUBOLT_PUBLISH_TOKEN'],
};

async function resolveToken(adapterId: PublishAdapterId): Promise<string | null> {
  const session = sessionTokens.get(adapterId);
  if (session) return session;

  const config = await readConfig();
  const stored = decryptToken(config.adapters[adapterId]?.token);
  if (stored) return stored;

  for (const key of ENV_TOKENS[adapterId]) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return null;
}

export async function getPublishConfig(): Promise<PublishConfigView> {
  const config = await readConfig();
  const adapters: PublishConfigView['adapters'] = {};

  for (const adapter of PUBLISH_ADAPTERS) {
    const stored = config.adapters[adapter.id];
    const token = await resolveToken(adapter.id);
    adapters[adapter.id] = {
      values: { ...defaultPublishValues(adapter.id), ...(stored?.values ?? {}) },
      hasToken: Boolean(token),
      tokenPersisted: Boolean(stored?.token),
    };
  }

  return {
    adapter: config.adapter,
    adapters,
    encryptionAvailable: safeStorage.isEncryptionAvailable(),
  };
}

export async function savePublishConfig(input: PublishConfigInput): Promise<PublishConfigView> {
  const config = await readConfig();
  const adapterId =
    input.adapter && isPublishAdapterId(input.adapter) ? input.adapter : config.adapter;
  const current: StoredAdapter = config.adapters[adapterId] ?? {
    values: defaultPublishValues(adapterId),
  };

  if (input.values && typeof input.values === 'object') {
    current.values = {
      ...current.values,
      ...sanitizePublishValues(adapterId, input.values as Record<string, unknown>),
    };
  }

  if (typeof input.token === 'string') {
    const token = input.token.trim();
    if (!token) {
      current.token = undefined;
      sessionTokens.delete(adapterId);
    } else {
      sessionTokens.set(adapterId, token);
      current.token = encryptToken(token) ?? undefined;
    }
  }

  config.adapter = adapterId;
  config.adapters[adapterId] = current;
  await writeConfig(config);
  return getPublishConfig();
}

export async function publishSnapshot(
  request: PublishRequest,
  onProgress: PublishProgress = () => undefined,
): Promise<PublishResult> {
  const files = normalizeFiles(request.files);
  const singleHtml = typeof request.html === 'string' ? request.html : '';

  if (!files.length && !singleHtml.trim()) {
    throw new Error('There is nothing to publish yet.');
  }
  if (!isPublishAdapterId(request.adapter)) {
    throw new Error('Choose a publish target.');
  }

  const adapter = getPublishAdapter(request.adapter);
  if (!adapter) throw new Error('That publish target is not available.');

  const config = await readConfig();
  const values = {
    ...defaultPublishValues(adapter.id),
    ...(config.adapters[adapter.id]?.values ?? {}),
    ...sanitizePublishValues(adapter.id, request.values),
  };

  const errors = validatePublishValues(adapter.id, values);
  if (errors.length) throw new Error(errors.join(' '));

  const token = await resolveToken(adapter.id);
  if (adapter.tokenRequired && !token) {
    throw new Error(
      `${adapter.tokenLabel} is required. Paste it in Publish settings, or set ${ENV_TOKENS[adapter.id][0]} for automation.`,
    );
  }

  const effective: PublishRequest = files.length
    ? { ...request, files, html: undefined }
    : { ...request, html: singleHtml };

  switch (adapter.id) {
    case 'github-pr':
      return publishGitHub(values, token!, effective, onProgress);
    case 'netlify':
      return publishNetlify(values, token!, effective, onProgress);
    case 'vercel':
      return publishVercel(values, token!, effective, onProgress);
    case 'cloudflare-pages':
      return publishCloudflare(values, token!, effective, onProgress);
    case 'http':
      return publishHttp(values, token, effective, onProgress);
  }
}

/* ------------------------------------------------------------------ */
/* GitHub pull request                                                 */
/* ------------------------------------------------------------------ */

async function publishGitHub(
  values: Record<string, string>,
  token: string,
  request: PublishRequest,
  onProgress: PublishProgress,
): Promise<PublishResult> {
  const repo = values.repo.trim();
  const baseBranch = values.baseBranch.trim() || 'main';
  const publishPath = normalizePublishPath(values.publishPath || 'index.html');
  const previewPath = normalizePreviewPath(values.previewPath || '/');
  const siteUrl = (values.siteUrl ?? '').trim();
  const branchPrefix = values.branchPrefix.trim() || 'cubolt/publish';
  const branch = normalizeBranch(values.branch || defaultBranchName(branchPrefix));

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new Error('Enter the repository as owner/name, for example XKFS/cubolt-demo.');
  }
  if (!baseBranch || !branch) throw new Error('Enter a base branch and a publish branch.');

  const [owner] = repo.split('/');
  const title = request.title?.trim() || 'Cubolt snapshot';
  const files = request.files ?? [];
  const singleHtml = request.html ?? '';
  const pageCount = files.length || 1;
  const commitMessage = files.length
    ? `Publish ${title} (${pageCount} pages) from Cubolt`
    : `Publish ${title} from Cubolt`;
  const pullRequestTitle = `Publish Cubolt snapshot: ${title}`;
  const pullRequestBody = [
    'This pull request was generated by Cubolt.',
    '',
    `- Site: ${title}`,
    `- Pages: ${pageCount}`,
    files.length ? `- Files: ${files.length} (bundle)` : `- File: \`${publishPath}\``,
    siteUrl ? `- Source: ${siteUrl}` : '',
    `- Published: ${new Date().toISOString()}`,
    '',
    'The exported documents are static snapshots of the rendered pages. They are',
    'not framework source. Preview them through the host Deploy Preview, then',
    'merge only if you want to publish them.',
  ]
    .filter(Boolean)
    .join('\n');

  const api = githubClient(token);

  onProgress('Reading the base branch…');
  const baseRef = await api.get<{ object: { sha: string } }>(
    `/repos/${repo}/git/ref/heads/${encodeRef(baseBranch)}`,
  );
  const baseSha = baseRef.object.sha;

  const baseCommit = await api.get<{ tree: { sha: string } }>(
    `/repos/${repo}/git/commits/${baseSha}`,
  );

  const treeEntries: Array<{ path: string; mode: string; type: string; sha: string }> = [];

  if (files.length) {
    const prefix = repoDirectory(publishPath);
    const bytes = files.reduce((sum, file) => sum + file.content.length, 0);
    onProgress(`Uploading ${files.length} pages (${Math.round(bytes / 1024)} KB)…`);

    for (const file of files) {
      const blob = await api.post<{ sha: string }>(`/repos/${repo}/git/blobs`, {
        content: file.content,
        encoding: 'utf-8',
      });
      treeEntries.push({
        path: repoJoin(prefix, file.path),
        mode: '100644',
        type: 'blob',
        sha: blob.sha,
      });
    }
  } else {
    onProgress(`Uploading ${Math.round(singleHtml.length / 1024)} KB of HTML…`);
    const blob = await api.post<{ sha: string }>(`/repos/${repo}/git/blobs`, {
      content: singleHtml,
      encoding: 'utf-8',
    });
    treeEntries.push({
      path: publishPath,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  onProgress('Writing the snapshot tree…');
  const tree = await api.post<{ sha: string }>(`/repos/${repo}/git/trees`, {
    base_tree: baseCommit.tree.sha,
    tree: treeEntries,
  });

  onProgress('Creating the commit…');
  const commit = await api.post<{ sha: string; html_url: string }>(
    `/repos/${repo}/git/commits`,
    {
      message: commitMessage,
      tree: tree.sha,
      parents: [baseSha],
    },
  );

  onProgress(`Creating branch ${branch}…`);
  try {
    await api.post(`/repos/${repo}/git/refs`, {
      ref: `refs/heads/${branch}`,
      sha: commit.sha,
    });
  } catch (error) {
    if (!isAlreadyExists(error)) throw error;
    onProgress(`Branch ${branch} exists; moving it to the new commit…`);
    await api.patch(`/repos/${repo}/git/refs/heads/${encodeRef(branch)}`, {
      sha: commit.sha,
      force: true,
    });
  }

  onProgress('Opening the pull request…');
  let pull: { number: number; html_url: string };
  try {
    pull = await api.post<{ number: number; html_url: string }>(`/repos/${repo}/pulls`, {
      title: pullRequestTitle,
      head: branch,
      base: baseBranch,
      body: pullRequestBody,
    });
  } catch (error) {
    if (!isAlreadyExists(error)) throw error;
    const existing = await api.get<Array<{ number: number; html_url: string }>>(
      `/repos/${repo}/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`,
    );
    if (!existing.length) throw error;
    pull = existing[0];
    onProgress(`Updated the existing pull request #${pull.number}.`);
  }

  const previewUrl = derivePreviewUrl(siteUrl, previewPath, pull.number);
  onProgress(previewUrl ? `Preview: ${previewUrl}` : 'Published. Open the pull request for the preview.');

  return {
    adapter: 'github-pr',
    url: previewUrl || pull.html_url,
    label: previewUrl ? 'Deploy Preview' : 'Pull request',
    message: `Published ${repo} to ${branch}.`,
    links: [
      { label: `Pull request #${pull.number}`, href: pull.html_url },
      { label: 'Commit', href: commit.html_url },
      ...(previewUrl ? [{ label: 'Deploy Preview', href: previewUrl }] : []),
    ],
    meta: {
      repo,
      branch,
      commitSha: commit.sha,
      commitUrl: commit.html_url,
      pullRequestNumber: pull.number,
      pullRequestUrl: pull.html_url,
      previewUrl,
    },
  };
}

function encodeRef(value: string): string {
  return value
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
}

class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

function isAlreadyExists(error: unknown): boolean {
  return error instanceof GitHubError && (error.status === 422 || error.status === 409);
}

function githubClient(token: string) {
  const base =
    process.env.CUBOLT_GITHUB_API_BASE?.trim().replace(/\/+$/, '') || 'https://api.github.com';

  async function call<T>(method: string, endpoint: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${base}${endpoint}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          'User-Agent': 'Cubolt',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw new Error(
        `Could not reach GitHub. ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const text = await response.text();
    if (!response.ok) {
      let detail = text;
      try {
        const parsed = JSON.parse(text) as { message?: string };
        if (parsed.message) detail = parsed.message;
      } catch {
        // Keep the raw body.
      }
      if (response.status === 401) {
        throw new GitHubError(
          'GitHub rejected the token. Check that it is valid and not expired.',
          401,
          detail,
        );
      }
      if (response.status === 403) {
        throw new GitHubError(
          `GitHub denied the request: ${detail}. The token needs repository contents and pull request access.`,
          403,
          detail,
        );
      }
      throw new GitHubError(`GitHub error ${response.status}: ${detail}`, response.status, detail);
    }

    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }

  return {
    get: <T>(endpoint: string) => call<T>('GET', endpoint),
    post: <T>(endpoint: string, body?: unknown) => call<T>('POST', endpoint, body),
    patch: <T>(endpoint: string, body?: unknown) => call<T>('PATCH', endpoint, body),
  };
}

/* ------------------------------------------------------------------ */
/* Netlify                                                             */
/* ------------------------------------------------------------------ */

interface NetlifyDeploy {
  id: string;
  state?: string;
  required?: string[];
  deploy_url?: string;
  ssl_url?: string;
  url?: string;
  error_message?: string;
}

async function publishNetlify(
  values: Record<string, string>,
  token: string,
  request: PublishRequest,
  onProgress: PublishProgress,
): Promise<PublishResult> {
  const siteId = values.siteId.trim();
  const { filePath, urlPath } = deployPathToFile(values.deployPath || '/');
  const draft = values.mode !== 'production';

  const files = request.files ?? [];
  const targets = files.length
    ? files.map((file) => ({
        filePath: deployJoin(filePath, file.path),
        content: file.content,
      }))
    : [{ filePath, content: request.html ?? '' }];

  const digests = new Map(
    targets.map((target) => [target.filePath, sha1(target.content)]),
  );
  const deployFiles: Record<string, string> = {};
  for (const [target, digest] of digests) deployFiles[target] = digest;

  onProgress(
    `Creating a ${draft ? 'draft' : 'production'} Netlify deploy` +
      (files.length ? ` with ${files.length} pages…` : '…'),
  );
  const deploy = await netlifyFetch<NetlifyDeploy>(token, 'POST', `/sites/${encodeURIComponent(siteId)}/deploys`, {
    files: deployFiles,
    draft,
  });

  if (!deploy.id) throw new Error('Netlify did not return a deploy id.');

  const required = new Set(deploy.required ?? []);
  const uploads = deploy.required
    ? targets.filter((target) => required.has(digests.get(target.filePath) ?? ''))
    : targets;

  for (const target of uploads) {
    onProgress(`Uploading ${target.filePath} (${Math.round(target.content.length / 1024)} KB)…`);
    await netlifyFetchRaw(token, 'PUT', `/deploys/${deploy.id}/files${target.filePath}`, target.content);
  }

  onProgress('Waiting for Netlify to finish the deploy…');
  const finished = await poll(async () => {
    const current = await netlifyFetch<NetlifyDeploy>(token, 'GET', `/deploys/${deploy.id}`);
    if (current.state === 'error') {
      throw new Error(current.error_message || 'Netlify reported a failed deploy.');
    }
    return current.state === 'ready' ? current : null;
  }, 120_000, 2_000);

  const base = draft
    ? finished.deploy_url || finished.ssl_url || finished.url
    : finished.ssl_url || finished.url || finished.deploy_url;
  const url = base ? joinSiteUrl(base, urlPath) || base : '';
  const adminUrl = `https://app.netlify.com/sites/${encodeURIComponent(siteId)}/deploys/${finished.id}`;

  onProgress(url ? `Deploy: ${url}` : 'Deploy finished. Open Netlify for the URL.');

  return {
    adapter: 'netlify',
    url: url || adminUrl,
    label: draft ? 'Preview deploy' : 'Live site',
    message: draft
      ? 'Draft deploy finished. It does not change the live site until you promote it.'
      : 'Production deploy finished.',
    links: [
      ...(url ? [{ label: draft ? 'Preview deploy' : 'Live site', href: url }] : []),
      { label: 'Netlify deploy', href: adminUrl },
    ],
    meta: {
      siteId,
      deployId: finished.id,
      state: finished.state ?? 'ready',
      draft: draft ? 'true' : 'false',
    },
  };
}

async function netlifyFetch<T>(
  token: string,
  method: string,
  endpoint: string,
  body?: unknown,
): Promise<T> {
  return netlifyRequest<T>(token, method, endpoint, {
    body: body === undefined ? undefined : JSON.stringify(body),
    contentType: 'application/json',
  });
}

async function netlifyFetchRaw(
  token: string,
  method: string,
  endpoint: string,
  body: string,
): Promise<void> {
  await netlifyRequest(token, method, endpoint, {
    body,
    contentType: 'application/octet-stream',
  });
}

async function netlifyRequest<T = unknown>(
  token: string,
  method: string,
  endpoint: string,
  options: { body?: string; contentType: string },
): Promise<T> {
  const base =
    process.env.CUBOLT_NETLIFY_API_BASE?.trim().replace(/\/+$/, '') ||
    'https://api.netlify.com/api/v1';
  let response: Response;
  try {
    response = await fetch(`${base}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': options.contentType,
        'User-Agent': 'Cubolt',
      },
      body: options.body,
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    throw new Error(
      `Could not reach Netlify. ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const text = await response.text();
  if (!response.ok) {
    let detail = text;
    try {
      const parsed = JSON.parse(text) as { message?: string; error?: string };
      if (parsed.message || parsed.error) detail = parsed.message || parsed.error || detail;
    } catch {
      // Keep the raw body.
    }
    if (response.status === 401) {
      throw new Error('Netlify rejected the token. Check that it is valid and not expired.');
    }
    if (response.status === 404) {
      throw new Error(`Netlify could not find that site or deploy: ${detail}`);
    }
    throw new Error(`Netlify error ${response.status}: ${detail}`);
  }

  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

/* ------------------------------------------------------------------ */
/* Vercel                                                              */
/* ------------------------------------------------------------------ */

interface VercelDeployment {
  id: string;
  url: string;
  readyState?: string;
  alias?: string[];
  errorMessage?: string;
}

async function publishVercel(
  values: Record<string, string>,
  token: string,
  request: PublishRequest,
  onProgress: PublishProgress,
): Promise<PublishResult> {
  const project = values.project.trim();
  const { filePath, urlPath } = deployPathToFile(values.deployPath || '/');
  const target = values.mode === 'production' ? 'production' : undefined;
  const teamId = (values.teamId ?? '').trim();
  const query = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';

  const bundle = request.files ?? [];
  const targets = bundle.length
    ? bundle.map((file) => ({ file: deployJoin(filePath, file.path), content: file.content }))
    : [{ file: filePath, content: request.html ?? '' }];

  const files = targets.map((target) => ({
    file: target.file.replace(/^\/+/, ''),
    data: Buffer.from(target.content, 'utf8').toString('base64'),
    encoding: 'base64',
  }));

  onProgress(
    `Creating a ${target === 'production' ? 'production' : 'preview'} Vercel deployment` +
      (bundle.length ? ` with ${bundle.length} pages…` : '…'),
  );
  const created = await vercelFetch<VercelDeployment>(token, 'POST', `/v13/deployments${query}`, {
    name: project,
    files,
    projectSettings: { framework: null },
    ...(target ? { target } : {}),
  });

  if (!created.id) throw new Error('Vercel did not return a deployment id.');

  onProgress('Waiting for Vercel to finish the deployment…');
  const finished = await poll(async () => {
    const current = await vercelFetch<VercelDeployment>(
      token,
      'GET',
      `/v13/deployments/${created.id}${query}`,
    );
    if (current.readyState === 'ERROR' || current.readyState === 'CANCELED') {
      throw new Error(current.errorMessage || `Vercel deployment ${current.readyState.toLowerCase()}.`);
    }
    return current.readyState === 'READY' ? current : null;
  }, 120_000, 2_000);

  const base = finished.alias?.[0]
    ? `https://${finished.alias[0]}`
    : `https://${finished.url || created.url}`;
  const url = joinSiteUrl(base, urlPath) || base;
  const dashboard = `https://vercel.com/${teamId ? `${teamId}/` : ''}${project}/${finished.id}`;

  onProgress(`Deployment: ${url}`);

  return {
    adapter: 'vercel',
    url,
    label: target === 'production' ? 'Production deployment' : 'Preview deployment',
    message:
      target === 'production'
        ? 'Production deployment is ready.'
        : 'Preview deployment is ready. Production aliases were not changed.',
    links: [
      { label: target === 'production' ? 'Production' : 'Preview', href: url },
      { label: 'Vercel dashboard', href: dashboard },
    ],
    meta: {
      project,
      deploymentId: finished.id,
      readyState: finished.readyState ?? 'READY',
    },
  };
}

async function vercelFetch<T>(
  token: string,
  method: string,
  endpoint: string,
  body?: unknown,
): Promise<T> {
  const base =
    process.env.CUBOLT_VERCEL_API_BASE?.trim().replace(/\/+$/, '') || 'https://api.vercel.com';
  let response: Response;
  try {
    response = await fetch(`${base}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Cubolt',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    throw new Error(
      `Could not reach Vercel. ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const text = await response.text();
  if (!response.ok) {
    let detail = text;
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string };
      detail = parsed.error?.message || parsed.message || detail;
    } catch {
      // Keep the raw body.
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(`Vercel rejected the token: ${detail}`);
    }
    throw new Error(`Vercel error ${response.status}: ${detail}`);
  }

  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

/* ------------------------------------------------------------------ */
/* Cloudflare Pages                                                    */
/* ------------------------------------------------------------------ */

interface CloudflareEnvelope<T> {
  success: boolean;
  result: T;
  errors?: Array<{ code?: number; message?: string }>;
  messages?: Array<{ message?: string }>;
}

interface CloudflareProject {
  name: string;
  production_branch?: string;
  subdomain?: string;
}

interface CloudflareDeployment {
  id: string;
  url?: string;
  aliases?: string[] | null;
  environment?: string;
  latest_stage?: { name?: string; status?: string };
}

interface CloudflareFile {
  path: string;
  content: string;
  hash: string;
  contentType: string;
  size: number;
}

class CloudflareError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail: string,
  ) {
    super(message);
    this.name = 'CloudflareError';
  }
}

async function publishCloudflare(
  values: Record<string, string>,
  token: string,
  request: PublishRequest,
  onProgress: PublishProgress,
): Promise<PublishResult> {
  const accountId = values.accountId.trim();
  const project = values.project.trim();
  const { filePath, urlPath } = deployPathToFile(values.deployPath || '/');
  const production = values.mode === 'production';
  const title = request.title?.trim() || 'Cubolt site';

  const bundle = request.files ?? [];
  const targets = bundle.length
    ? bundle.map((file) => ({
        path: deployJoin(filePath, file.path).replace(/^\/+/, ''),
        content: file.content,
      }))
    : [{ path: filePath.replace(/^\/+/, ''), content: request.html ?? '' }];

  const files: CloudflareFile[] = targets.map((target) => ({
    ...target,
    hash: cloudflareHash(target.content, target.path),
    contentType: cloudflareContentType(target.path),
    size: Buffer.byteLength(target.content, 'utf8'),
  }));

  if (files.length > 20_000) {
    throw new Error('Cloudflare Pages accepts at most 20,000 files per deployment.');
  }
  const oversized = files.find((file) => file.size > 25 * 1024 * 1024);
  if (oversized) {
    throw new Error(`${oversized.path} is larger than the Cloudflare Pages 25 MiB file limit.`);
  }

  const projectInfo = await ensureCloudflareProject(
    token,
    accountId,
    project,
    onProgress,
  );
  const productionBranch = projectInfo.production_branch?.trim() || 'main';

  onProgress('Requesting a Cloudflare upload token…');
  const { jwt } = await cloudflareApi<{ jwt?: string }>(
    token,
    'GET',
    `/accounts/${accountId}/pages/projects/${project}/upload-token`,
  );
  if (!jwt) throw new Error('Cloudflare did not return an upload token.');

  const hashes = files.map((file) => file.hash);
  let missing = hashes;
  try {
    const result = await cloudflareRequest<string[]>(jwt, 'POST', '/pages/assets/check-missing', {
      body: JSON.stringify({ hashes }),
      contentType: 'application/json',
    });
    if (Array.isArray(result)) missing = result;
  } catch {
    // If the cache check fails, upload every file instead.
  }

  const missingSet = new Set(missing);
  const pending = files.filter((file) => missingSet.has(file.hash));
  if (pending.length) {
    onProgress(
      `Uploading ${pending.length} of ${files.length} file${files.length === 1 ? '' : 's'} to Cloudflare Pages…`,
    );
  }

  const chunkSize = 25;
  for (let index = 0; index < pending.length; index += chunkSize) {
    const chunk = pending.slice(index, index + chunkSize);
    const payload = chunk.map((file) => ({
      key: file.hash,
      value: Buffer.from(file.content, 'utf8').toString('base64'),
      metadata: { contentType: file.contentType },
      base64: true,
    }));
    await cloudflareRequest(jwt, 'POST', '/pages/assets/upload', {
      body: JSON.stringify(payload),
      contentType: 'application/json',
      timeoutMs: 120_000,
    });
  }

  try {
    await cloudflareRequest(jwt, 'POST', '/pages/assets/upsert-hashes', {
      body: JSON.stringify({ hashes }),
      contentType: 'application/json',
    });
  } catch {
    // Not fatal: the deployment still works, but the next upload may be slower.
  }

  const manifest: Record<string, string> = {};
  for (const file of files) manifest[`/${file.path}`] = file.hash;

  const branch = production ? productionBranch : 'cubolt-preview';
  const form = new FormData();
  form.append('manifest', JSON.stringify(manifest));
  form.append('branch', branch);
  form.append('commit_message', `Publish ${title} from Cubolt`);
  form.append('commit_dirty', 'true');

  onProgress(
    `Creating a ${production ? 'production' : 'preview'} Cloudflare Pages deployment` +
      (bundle.length ? ` with ${bundle.length} pages…` : '…'),
  );
  const created = await cloudflareRequest<CloudflareDeployment>(
    token,
    'POST',
    `/accounts/${accountId}/pages/projects/${project}/deployments`,
    { body: form, timeoutMs: 180_000 },
  );
  if (!created.id) throw new Error('Cloudflare did not return a deployment id.');

  onProgress('Waiting for Cloudflare to finish the deployment…');
  const finished = await poll(
    async () => {
      const current = await cloudflareApi<CloudflareDeployment>(
        token,
        'GET',
        `/accounts/${accountId}/pages/projects/${project}/deployments/${created.id}`,
      );
      const status = current.latest_stage?.status;
      if (status === 'failure' || status === 'canceled') {
        throw new Error(`Cloudflare Pages reported a ${status} deployment.`);
      }
      return !status || status === 'success' || status === 'skipped' ? current : null;
    },
    180_000,
    2_000,
  );

  const deploymentUrl = finished.url || created.url || finished.aliases?.[0] || '';
  const base = production
    ? projectInfo.subdomain
      ? `https://${projectInfo.subdomain}`
      : `https://${project}.pages.dev`
    : deploymentUrl;
  const url = base ? joinSiteUrl(base, urlPath) || base : '';
  const dashboard = `https://dash.cloudflare.com/${encodeURIComponent(accountId)}/workers-and-pages`;

  onProgress(url ? `Deployment: ${url}` : 'Deployment finished. Open Cloudflare for the URL.');

  return {
    adapter: 'cloudflare-pages',
    url: url || dashboard,
    label: production ? 'Live site' : 'Preview deployment',
    message: production
      ? 'Production deployment is ready.'
      : 'Preview deployment is ready. Production was not changed.',
    links: [
      ...(url
        ? [{ label: production ? 'Live site' : 'Preview deployment', href: url }]
        : []),
      { label: 'Cloudflare dashboard', href: dashboard },
    ],
    meta: {
      accountId,
      project,
      deploymentId: finished.id,
      environment: finished.environment ?? (production ? 'production' : 'preview'),
      branch,
      files: files.length,
    },
  };
}

async function ensureCloudflareProject(
  token: string,
  accountId: string,
  project: string,
  onProgress: PublishProgress,
): Promise<CloudflareProject> {
  try {
    const existing = await cloudflareApi<CloudflareProject>(
      token,
      'GET',
      `/accounts/${accountId}/pages/projects/${project}`,
    );
    if (existing?.name) return existing;
  } catch (error) {
    if (!(error instanceof CloudflareError && error.status === 404)) throw error;
  }

  onProgress(`Creating the Cloudflare Pages project ${project}…`);
  try {
    return await cloudflareApi<CloudflareProject>(
      token,
      'POST',
      `/accounts/${accountId}/pages/projects`,
      { name: project, production_branch: 'main' },
    );
  } catch (error) {
    // A concurrent create (or a retry) can race; read the project again.
    try {
      return await cloudflareApi<CloudflareProject>(
        token,
        'GET',
        `/accounts/${accountId}/pages/projects/${project}`,
      );
    } catch {
      throw error;
    }
  }
}

async function cloudflareApi<T>(
  token: string,
  method: string,
  endpoint: string,
  body?: unknown,
): Promise<T> {
  return cloudflareRequest<T>(token, method, endpoint, {
    body: body === undefined ? undefined : JSON.stringify(body),
    contentType: 'application/json',
  });
}

async function cloudflareRequest<T>(
  token: string,
  method: string,
  endpoint: string,
  options: { body?: string | FormData; contentType?: string; timeoutMs?: number },
): Promise<T> {
  const base =
    process.env.CUBOLT_CLOUDFLARE_API_BASE?.trim().replace(/\/+$/, '') ||
    'https://api.cloudflare.com/client/v4';
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'User-Agent': 'Cubolt',
  };
  if (options.contentType) headers['Content-Type'] = options.contentType;

  let response: Response;
  try {
    response = await fetch(`${base}${endpoint}`, {
      method,
      headers,
      body: options.body,
      signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
    });
  } catch (error) {
    throw new Error(
      `Could not reach Cloudflare. ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const text = await response.text();
  let parsed: unknown;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      // Keep the raw body for the error message.
    }
  }

  const envelope =
    parsed && typeof parsed === 'object'
      ? (parsed as CloudflareEnvelope<T>)
      : undefined;
  if (!response.ok || envelope?.success === false) {
    const detail =
      envelope?.errors
        ?.map((entry) => entry.message)
        .filter(Boolean)
        .join('; ') || text.slice(0, 300);
    if (response.status === 401 || response.status === 403) {
      throw new CloudflareError(`Cloudflare rejected the token: ${detail}`, response.status, detail);
    }
    if (response.status === 404) {
      throw new CloudflareError(
        `Cloudflare could not find that account or project: ${detail}`,
        response.status,
        detail,
      );
    }
    throw new CloudflareError(`Cloudflare error ${response.status}: ${detail}`, response.status, detail);
  }

  if (!text) return undefined as T;
  if (envelope && 'result' in envelope) return envelope.result;
  return parsed as T;
}

/** Cloudflare's content hash: BLAKE3(base64(contents) + extension), 32 hex chars. */
function cloudflareHash(content: string, filePath: string): string {
  const extension = path.extname(filePath).replace(/^\./, '');
  const base64 = Buffer.from(content, 'utf8').toString('base64');
  const digest = blake3.create({}).update(base64).update(extension).digest();
  return Buffer.from(digest).toString('hex').slice(0, 32);
}

function cloudflareContentType(filePath: string): string {
  switch (path.extname(filePath).toLowerCase().replace(/^\./, '')) {
    case 'html':
    case 'htm':
      return 'text/html';
    case 'css':
      return 'text/css';
    case 'js':
    case 'mjs':
      return 'text/javascript';
    case 'json':
      return 'application/json';
    case 'txt':
      return 'text/plain';
    case 'xml':
      return 'application/xml';
    case 'svg':
      return 'image/svg+xml';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'avif':
      return 'image/avif';
    case 'ico':
      return 'image/x-icon';
    case 'woff':
      return 'font/woff';
    case 'woff2':
      return 'font/woff2';
    case 'ttf':
      return 'font/ttf';
    case 'otf':
      return 'font/otf';
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mp3':
      return 'audio/mpeg';
    case 'pdf':
      return 'application/pdf';
    case 'wasm':
      return 'application/wasm';
    default:
      return 'application/octet-stream';
  }
}

/* ------------------------------------------------------------------ */
/* Generic HTTP endpoint                                               */
/* ------------------------------------------------------------------ */

async function publishHttp(
  values: Record<string, string>,
  token: string | null,
  request: PublishRequest,
  onProgress: PublishProgress,
): Promise<PublishResult> {
  const endpoint = values.endpoint.trim();
  const method = (values.method || 'POST').toUpperCase();
  const files = request.files ?? [];
  const bundle = files.length > 0;
  // A bundle is always JSON: a single HTML body cannot carry several pages.
  const format = bundle || values.format === 'json' ? 'json' : 'html';

  const headers: Record<string, string> = {
    'Content-Type': format === 'json' ? 'application/json' : 'text/html; charset=utf-8',
    'User-Agent': 'Cubolt',
  };

  if (values.headers?.trim()) {
    const extra = JSON.parse(values.headers) as Record<string, unknown>;
    for (const [key, value] of Object.entries(extra)) {
      if (typeof value === 'string') headers[key] = value;
    }
  }

  if (token) {
    const header = values.tokenHeader.trim() || 'Authorization';
    const prefix = values.tokenPrefix.trim();
    headers[header] = prefix ? `${prefix} ${token}` : token;
  }

  onProgress(
    bundle
      ? `Sending ${files.length} pages to ${endpointHost(endpoint)}…`
      : `Sending the page to ${endpointHost(endpoint)}…`,
  );
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method,
      headers,
      body: bundle
        ? JSON.stringify({
            title: request.title ?? '',
            files: files.map((file) => ({ path: file.path, content: file.content })),
          })
        : format === 'json'
          ? JSON.stringify({ html: request.html ?? '', title: request.title ?? '' })
          : request.html ?? '',
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    throw new Error(
      `Could not reach the endpoint. ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`The endpoint returned ${response.status}: ${text.slice(0, 300)}`);
  }

  let responseUrl = '';
  if (text.trim()) {
    try {
      const parsed: unknown = JSON.parse(text);
      const candidate = readPath(parsed, values.responseUrlField.trim() || 'url');
      if (typeof candidate === 'string' && /^https?:\/\//i.test(candidate)) {
        responseUrl = candidate;
      }
    } catch {
      // A non-JSON response is still a successful publish.
    }
  }
  if (!responseUrl) responseUrl = response.headers.get('location') || endpoint;

  onProgress(`Endpoint accepted the page (${response.status}).`);

  return {
    adapter: 'http',
    url: responseUrl,
    label: 'Endpoint',
    message: `The endpoint accepted the page with status ${response.status}.`,
    links: [
      { label: 'Endpoint', href: endpoint },
      ...(responseUrl !== endpoint ? [{ label: 'Returned URL', href: responseUrl }] : []),
    ],
    meta: {
      endpoint,
      status: response.status,
      method,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

function sha1(value: string): string {
  return createHash('sha1').update(value, 'utf8').digest('hex');
}

function normalizeFiles(files: PublishFile[] | undefined): PublishFile[] {
  if (!Array.isArray(files)) return [];
  return files
    .filter(
      (file) =>
        file && typeof file.path === 'string' && typeof file.content === 'string',
    )
    .map((file) => ({ path: sanitizeBundlePath(file.path), content: file.content }));
}

function sanitizeBundlePath(value: string): string {
  const clean = value.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!clean || clean.split('/').some((part) => part === '..' || part === '.')) {
    throw new Error('Bundle paths must stay inside the export folder.');
  }
  return clean;
}

function repoDirectory(filePath: string): string {
  const cut = filePath.lastIndexOf('/');
  return cut < 0 ? '' : filePath.slice(0, cut);
}

function repoJoin(prefix: string, filePath: string): string {
  return prefix ? `${prefix}/${filePath}` : filePath;
}

/** Join a deploy entry file (`/cubolt/index.html`) with a bundle path. */
function deployJoin(entryFile: string, filePath: string): string {
  const cut = entryFile.lastIndexOf('/');
  const prefix = cut < 0 ? '' : entryFile.slice(0, cut + 1);
  const clean = filePath.replace(/^\/+/, '');
  return `${prefix}${clean}`.replace(/\/{2,}/g, '/');
}

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return endpoint;
  }
}

async function poll<T>(
  check: () => Promise<T | null>,
  timeoutMs: number,
  intervalMs: number,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;

  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result !== null) return result;
    } catch (error) {
      lastError = error;
    }
    await delay(intervalMs);
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error('The deploy did not become ready in time. Open the host dashboard to check it.');
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

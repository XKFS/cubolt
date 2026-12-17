import { execFile } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { GitCloneResult, GitCommit, GitDiffResult, GitFileChange, GitStatus } from './shared';

export type { GitCloneResult, GitCommit, GitDiffResult, GitFileChange, GitStatus };

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 16 * 1024 * 1024;
const DIFF_LIMIT = 400 * 1024;

interface GitOutput {
  stdout: string;
  stderr: string;
}

async function runGit(
  cwd: string,
  args: string[],
  options: { timeoutMs?: number } = {},
): Promise<string> {
  try {
    const result = await execFileAsync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER,
      windowsHide: true,
      timeout: options.timeoutMs ?? 30_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return result.stdout ?? '';
  } catch (error) {
    throw normalizeGitError(error);
  }
}

async function runGitRaw(
  cwd: string,
  args: string[],
  options: { timeoutMs?: number } = {},
): Promise<GitOutput> {
  try {
    const result = await execFileAsync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER,
      windowsHide: true,
      timeout: options.timeoutMs ?? 30_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return { stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
  } catch (error) {
    throw normalizeGitError(error);
  }
}

function normalizeGitError(error: unknown): Error {
  if (error && typeof error === 'object') {
    const record = error as {
      code?: string | number;
      stderr?: string;
      stdout?: string;
      message?: string;
      killed?: boolean;
      signal?: string;
    };
    if (record.code === 'ENOENT') {
      return new Error('Git is not installed or is not on PATH.');
    }
    if (record.killed || record.signal === 'SIGTERM') {
      return new Error('Git took too long to respond. Check your network or repository state.');
    }
    const detail = (record.stderr || record.stdout || record.message || '').trim();
    if (detail) return new Error(stripAnsi(detail));
  }
  return error instanceof Error ? error : new Error(String(error));
}

function stripAnsi(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
}

async function getRepoRoot(rootPath: string): Promise<string | null> {
  try {
    const top = (await runGit(rootPath, ['rev-parse', '--show-toplevel'])).trim();
    if (!top) return null;
    return path.resolve(top);
  } catch {
    return null;
  }
}

export function normalizeGitPath(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Invalid file path.');
  const raw = value.trim();
  if (raw.startsWith('/') || raw.startsWith('\\') || /^[A-Za-z]:/.test(raw)) {
    throw new Error('Invalid file path.');
  }
  const clean = raw.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!clean || clean.split('/').some((part) => part === '..' || part === '.' || part === '')) {
    throw new Error('File paths must stay inside the repository.');
  }
  if (clean.includes('\0') || clean.startsWith('-')) {
    throw new Error('Invalid file path.');
  }
  return clean;
}

function normalizePaths(paths: unknown): string[] {
  if (paths === undefined) return [];
  if (!Array.isArray(paths)) throw new Error('Invalid file list.');
  return [...new Set(paths.map(normalizeGitPath))];
}

function conflictCode(x: string, y: string): boolean {
  return ['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'].includes(`${x}${y}`);
}

export function statusCodeFor(x: string, y: string): string {
  if (x === '?' && y === '?') return 'U';
  if (conflictCode(x, y)) return '!';
  const letter = x !== ' ' ? x : y;
  return letter === ' ' ? 'M' : letter;
}

export function parseBranchHeader(header: string): {
  branch: string | null;
  detached: boolean;
  unborn: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
} {
  const result = {
    branch: null as string | null,
    detached: false,
    unborn: false,
    upstream: null as string | null,
    ahead: 0,
    behind: 0,
  };

  if (!header.startsWith('## ')) return result;
  const body = header.slice(3).trim();

  if (body.startsWith('HEAD (no branch)')) {
    result.detached = true;
    return result;
  }

  const noCommits = /^No commits yet on (.+)$/.exec(body);
  if (noCommits) {
    result.branch = noCommits[1].trim();
    result.unborn = true;
    return result;
  }

  const initial = /^Initial commit on (.+)$/.exec(body);
  if (initial) {
    result.branch = initial[1].trim();
    result.unborn = true;
    return result;
  }

  const tracking = /^(.+?)\.\.\.(.+?)(?:\s+\[(.+)\])?$/.exec(body);
  if (tracking) {
    result.branch = tracking[1].trim();
    result.upstream = tracking[2].trim();
    const flags = tracking[3] ?? '';
    const ahead = /\bahead (\d+)/.exec(flags);
    const behind = /\bbehind (\d+)/.exec(flags);
    if (ahead) result.ahead = Number(ahead[1]);
    if (behind) result.behind = Number(behind[1]);
    return result;
  }

  result.branch = body.trim() || null;
  return result;
}

/**
 * Parse `git status --porcelain=v1 -z --branch` output.
 *
 * NUL-separated records look like `XY path`; rename/copy records are followed
 * by a second NUL-terminated token with the original path.
 */
export function parsePorcelainStatus(output: string): {
  branchHeader: string | null;
  files: GitFileChange[];
} {
  const tokens = output.split('\0');
  let branchHeader: string | null = null;
  const files: GitFileChange[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token) continue;

    if (token.startsWith('## ')) {
      branchHeader = token.replace(/\r$/, '');
      continue;
    }

    if (token.length < 4) continue;
    const x = token[0];
    const y = token[1];
    const rawPath = token.slice(3);
    const code = `${x}${y}`;
    const untracked = code === '??';
    const conflict = conflictCode(x, y);
    const renameOrCopy = x === 'R' || x === 'C' || y === 'R' || y === 'C';

    let filePath = rawPath;
    let origPath: string | undefined;
    if (renameOrCopy) {
      // In -z output the new path comes first, then the original path.
      const previous = tokens[index + 1];
      if (previous) {
        origPath = previous;
        index += 1;
      }
    }

    const staged = !untracked && x !== ' ' && x !== '?';
    const unstaged = untracked || (y !== ' ' && y !== '?');

    files.push({
      path: filePath.replace(/\\/g, '/'),
      origPath: origPath?.replace(/\\/g, '/'),
      status: code,
      code: statusCodeFor(x, y),
      staged,
      unstaged,
      untracked,
      conflict,
    });
  }

  return { branchHeader, files };
}

export async function readGitStatus(rootPath: string): Promise<GitStatus> {
  const resolvedRoot = path.resolve(rootPath);
  const repoRoot = await getRepoRoot(resolvedRoot);

  const empty: GitStatus = {
    isRepo: false,
    rootPath: resolvedRoot,
    repoRoot: null,
    branch: null,
    detached: false,
    unborn: false,
    upstream: null,
    ahead: 0,
    behind: 0,
    staged: [],
    unstaged: [],
    conflicted: [],
    remotes: [],
    commits: [],
  };
  if (!repoRoot) return empty;

  const raw = await runGit(repoRoot, [
    '--no-optional-locks',
    'status',
    '--porcelain=v1',
    '-z',
    '--branch',
    '--untracked-files=all',
  ]);
  const parsed = parsePorcelainStatus(raw);
  const branchInfo = parsed.branchHeader
    ? parseBranchHeader(parsed.branchHeader)
    : { branch: null, detached: false, unborn: false, upstream: null, ahead: 0, behind: 0 };

  let branch = branchInfo.branch;
  if (branchInfo.detached) {
    try {
      branch = (await runGit(repoRoot, ['rev-parse', '--short', 'HEAD'])).trim() || null;
    } catch {
      branch = null;
    }
  }

  let remotes: string[] = [];
  try {
    remotes = (await runGit(repoRoot, ['remote']))
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    remotes = [];
  }

  let commits: GitCommit[] = [];
  try {
    const log = await runGit(repoRoot, [
      'log',
      '-n',
      '12',
      '--pretty=format:%h%x1f%an%x1f%ar%x1f%s%x1e',
    ]);
    commits = log
      .split('\x1e')
      .map((entry) => entry.replace(/^\r?\n/, '').trim())
      .filter(Boolean)
      .map((entry) => {
        const [hash, author, date, subject] = entry.split('\x1f');
        return {
          hash: hash ?? '',
          author: author ?? '',
          date: date ?? '',
          subject: subject ?? '',
        };
      });
  } catch {
    commits = [];
  }

  const staged: GitFileChange[] = [];
  const unstaged: GitFileChange[] = [];
  const conflicted: GitFileChange[] = [];
  for (const file of parsed.files) {
    if (file.conflict) {
      conflicted.push(file);
      continue;
    }
    if (file.staged) staged.push(file);
    if (file.unstaged) unstaged.push(file);
  }

  return {
    isRepo: true,
    rootPath: resolvedRoot,
    repoRoot: repoRoot,
    branch,
    detached: branchInfo.detached,
    unborn: branchInfo.unborn,
    upstream: branchInfo.upstream,
    ahead: branchInfo.ahead,
    behind: branchInfo.behind,
    staged,
    unstaged,
    conflicted,
    remotes,
    commits,
  };
}

async function requireRepoRoot(rootPath: string): Promise<string> {
  const repoRoot = await getRepoRoot(path.resolve(rootPath));
  if (!repoRoot) throw new Error('This folder is not a Git repository.');
  return repoRoot;
}

export async function initGitRepo(rootPath: string): Promise<GitStatus> {
  const resolved = path.resolve(rootPath);
  await runGit(resolved, ['init']);
  return readGitStatus(resolved);
}

export async function stageGitPaths(rootPath: string, paths?: string[]): Promise<GitStatus> {
  const repoRoot = await requireRepoRoot(rootPath);
  const clean = normalizePaths(paths);
  if (clean.length) {
    await runGit(repoRoot, ['add', '--', ...clean]);
  } else {
    await runGit(repoRoot, ['add', '-A']);
  }
  return readGitStatus(rootPath);
}

export async function unstageGitPaths(rootPath: string, paths?: string[]): Promise<GitStatus> {
  const repoRoot = await requireRepoRoot(rootPath);
  const clean = normalizePaths(paths);
  let hasHead = true;
  try {
    await runGit(repoRoot, ['rev-parse', '--verify', 'HEAD']);
  } catch {
    hasHead = false;
  }

  if (hasHead) {
    if (clean.length) await runGit(repoRoot, ['reset', '-q', 'HEAD', '--', ...clean]);
    else await runGit(repoRoot, ['reset', '-q', 'HEAD']);
  } else {
    const targets = clean.length ? clean : ['.'];
    await runGit(repoRoot, ['rm', '-r', '--cached', '-q', '--', ...targets]);
  }
  return readGitStatus(rootPath);
}

export async function commitGitChanges(
  rootPath: string,
  message: string,
): Promise<GitStatus> {
  const repoRoot = await requireRepoRoot(rootPath);
  if (typeof message !== 'string' || !message.trim()) {
    throw new Error('Enter a commit message.');
  }
  if (message.length > 20_000) {
    throw new Error('The commit message is too long.');
  }
  await runGit(repoRoot, ['commit', '-m', message.trim()]);
  return readGitStatus(rootPath);
}

function syntheticDiff(filePath: string, content: string): string {
  const normalized = content.replace(/\r\n/g, '\n');
  if (!normalized) {
    return `diff --git a/${filePath} b/${filePath}\nnew file mode 100644\n--- /dev/null\n+++ b/${filePath}\n(empty file)`;
  }
  const lines = normalized.replace(/\n$/, '').split('\n');
  const body = lines.map((line) => `+${line}`).join('\n');
  return [
    `diff --git a/${filePath} b/${filePath}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${filePath}`,
    `@@ -0,0 +1,${lines.length} @@`,
    body,
  ].join('\n');
}

export async function readGitDiff(
  rootPath: string,
  filePath: string,
  staged = false,
): Promise<GitDiffResult> {
  const repoRoot = await requireRepoRoot(rootPath);
  const clean = normalizeGitPath(filePath);

  const status = await readGitStatus(rootPath);
  const change = [...status.staged, ...status.unstaged, ...status.conflicted].find(
    (entry) => entry.path === clean,
  );

  if (change?.untracked) {
    const absolute = path.resolve(repoRoot, ...clean.split('/'));
    const relative = path.relative(repoRoot, absolute);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error('File paths must stay inside the repository.');
    }
    let buffer: Buffer;
    try {
      buffer = await readFile(absolute);
    } catch {
      throw new Error(`Could not read ${clean}.`);
    }
    const sample = buffer.subarray(0, 8000);
    if (sample.includes(0)) {
      return { path: clean, staged: false, diff: `Binary file ${clean} is not shown.`, binary: true };
    }
    const text = buffer.toString('utf8');
    const truncated = text.length > DIFF_LIMIT;
    const diff = syntheticDiff(clean, truncated ? text.slice(0, DIFF_LIMIT) : text);
    return {
      path: clean,
      staged: false,
      diff: truncated ? `${diff}\n\n(diff truncated)` : diff,
      binary: false,
    };
  }

  const args = ['diff', '--no-color'];
  if (staged) args.push('--cached');
  args.push('--', clean);

  let diff = await runGit(repoRoot, args);
  if (!diff && !staged) {
    diff = await runGit(repoRoot, ['diff', '--no-color', '--cached', '--', clean]);
  }

  const binary = /^Binary files .* differ$/m.test(diff) || diff.includes('GIT binary patch');
  if (diff.length > DIFF_LIMIT) {
    diff = `${diff.slice(0, DIFF_LIMIT)}\n\n(diff truncated)`;
  }
  if (!diff) diff = 'No textual changes to show.';

  return { path: clean, staged, diff, binary };
}

export async function pushGitBranch(rootPath: string): Promise<GitStatus> {
  const repoRoot = await requireRepoRoot(rootPath);
  await runGit(repoRoot, ['push'], { timeoutMs: 120_000 });
  return readGitStatus(rootPath);
}

export async function pullGitBranch(rootPath: string): Promise<GitStatus> {
  const repoRoot = await requireRepoRoot(rootPath);
  await runGit(repoRoot, ['pull', '--ff-only'], { timeoutMs: 120_000 });
  return readGitStatus(rootPath);
}

export function cloneDirectoryName(url: string): string {
  if (typeof url !== 'string' || !url.trim()) throw new Error('Enter a repository URL.');
  const trimmed = url.trim();
  if (trimmed.startsWith('-')) throw new Error('Enter a valid repository URL.');

  let lastSegment = '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    let pathname: string;
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      throw new Error('Enter a valid repository URL.');
    }
    lastSegment = pathname.replace(/\/+$/, '').split('/').filter(Boolean).pop() ?? '';
  } else {
    const withoutTrailing = trimmed.replace(/\/+$/, '');
    lastSegment = withoutTrailing.split(/[\\/]/).pop() ?? '';
  }
  const name = lastSegment.replace(/\.git$/i, '').trim();
  if (!name || name === '.' || name === '..' || /[<>:"/\\|?*\0]/.test(name)) {
    throw new Error('Could not derive a folder name from that repository URL.');
  }
  return name;
}

export async function cloneGitRepo(
  url: string,
  parentDir: string,
): Promise<GitCloneResult> {
  const name = cloneDirectoryName(url);
  const parent = path.resolve(parentDir);
  const destination = path.join(parent, name);

  try {
    await access(destination);
    throw new Error(`A folder named “${name}” already exists in the chosen location.`);
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) throw error;
    // Missing destination is the expected path.
  }

  await runGit(parent, ['clone', '--', url.trim(), destination], { timeoutMs: 180_000 });
  return { path: destination, name };
}

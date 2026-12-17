// @vitest-environment node
import { execFile } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import {
  cloneDirectoryName,
  cloneGitRepo,
  commitGitChanges,
  initGitRepo,
  parseBranchHeader,
  parsePorcelainStatus,
  readGitDiff,
  readGitStatus,
  stageGitPaths,
  unstageGitPaths,
} from '../electron/git';

const execFileAsync = promisify(execFile);
const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) =>
      rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined),
    ),
  );
});

async function tempDir(prefix = 'cubolt-git-'): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function git(cwd: string, args: string[]): Promise<string> {
  const result = await execFileAsync('git', args, { cwd, encoding: 'utf8' });
  return result.stdout ?? '';
}

async function tempRepo(): Promise<string> {
  const dir = await tempDir();
  await git(dir, ['init', '-q']);
  await git(dir, ['config', 'user.name', 'Cubolt Test']);
  await git(dir, ['config', 'user.email', 'cubolt@example.com']);
  await git(dir, ['config', 'core.autocrlf', 'false']);
  await git(dir, ['config', 'commit.gpgsign', 'false']);
  return dir;
}

describe('git helpers', () => {
  it('derives a clone folder name from repository URLs', () => {
    expect(cloneDirectoryName('https://github.com/owner/site.git')).toBe('site');
    expect(cloneDirectoryName('https://github.com/owner/site/')).toBe('site');
    expect(cloneDirectoryName('git@github.com:owner/my-site.git')).toBe('my-site');
    expect(cloneDirectoryName('C:\\repos\\local-site')).toBe('local-site');
    expect(() => cloneDirectoryName('')).toThrow(/URL/);
    expect(() => cloneDirectoryName('--upload-pack=evil')).toThrow(/valid/);
    expect(() => cloneDirectoryName('https://example.com/')).toThrow(/folder name/);
  });

  it('parses branch headers', () => {
    expect(parseBranchHeader('## main')).toMatchObject({
      branch: 'main',
      upstream: null,
      ahead: 0,
      behind: 0,
      detached: false,
      unborn: false,
    });
    expect(parseBranchHeader('## main...origin/main [ahead 2, behind 1]')).toMatchObject({
      branch: 'main',
      upstream: 'origin/main',
      ahead: 2,
      behind: 1,
    });
    expect(parseBranchHeader('## No commits yet on main')).toMatchObject({
      branch: 'main',
      unborn: true,
    });
    expect(parseBranchHeader('## HEAD (no branch)')).toMatchObject({
      branch: null,
      detached: true,
    });
  });

  it('parses porcelain v1 NUL records including renames', () => {
    const output =
      '## main...origin/main [ahead 1]\0 M modified.txt\0?? new.txt\0A  staged.txt\0D  gone.txt\0R  new-name.txt\0old-name.txt\0UU conflict.txt\0';
    const parsed = parsePorcelainStatus(output);
    expect(parsed.branchHeader).toBe('## main...origin/main [ahead 1]');
    expect(parsed.files).toMatchObject([
      { path: 'modified.txt', code: 'M', staged: false, unstaged: true },
      { path: 'new.txt', code: 'U', untracked: true, staged: false, unstaged: true },
      { path: 'staged.txt', code: 'A', staged: true, unstaged: false },
      { path: 'gone.txt', code: 'D', staged: true, unstaged: false },
      { path: 'new-name.txt', origPath: 'old-name.txt', code: 'R', staged: true },
      { path: 'conflict.txt', code: '!', conflict: true },
    ]);
  });
});

describe('git repository operations', () => {
  it('initializes a repository and stages, unstages and commits files', async () => {
    const dir = await tempDir();
    const before = await readGitStatus(dir);
    expect(before.isRepo).toBe(false);

    const initialized = await initGitRepo(dir);
    await git(dir, ['config', 'user.name', 'Cubolt Test']);
    await git(dir, ['config', 'user.email', 'cubolt@example.com']);
    await git(dir, ['config', 'core.autocrlf', 'false']);
    await git(dir, ['config', 'commit.gpgsign', 'false']);
    expect(initialized.isRepo).toBe(true);
    expect(initialized.repoRoot).toBeTruthy();
    // Compare real paths: on GitHub's Windows runners os.tmpdir() can be the
    // 8.3 short name (RUNNER~1) while git reports the long toplevel path.
    expect(await realpath(initialized.repoRoot!)).toBe(await realpath(dir));
    expect(initialized.unborn).toBe(true);
    expect(initialized.branch).toBeTruthy();

    await writeFile(path.join(dir, 'index.html'), '<h1>Hello</h1>\n', 'utf8');
    const untracked = await readGitStatus(dir);
    expect(untracked.unstaged).toHaveLength(1);
    expect(untracked.unstaged[0]).toMatchObject({ path: 'index.html', code: 'U', untracked: true });
    expect(untracked.staged).toHaveLength(0);

    const diff = await readGitDiff(dir, 'index.html', false);
    expect(diff.diff).toContain('+++ b/index.html');
    expect(diff.diff).toContain('+<h1>Hello</h1>');

    const staged = await stageGitPaths(dir, ['index.html']);
    expect(staged.staged).toMatchObject([{ path: 'index.html', code: 'A', staged: true }]);
    expect(staged.unstaged).toHaveLength(0);

    const unstaged = await unstageGitPaths(dir, ['index.html']);
    expect(unstaged.staged).toHaveLength(0);
    expect(unstaged.unstaged).toHaveLength(1);

    await stageGitPaths(dir);
    const committed = await commitGitChanges(dir, 'Add the home page');
    expect(committed.staged).toHaveLength(0);
    expect(committed.unstaged).toHaveLength(0);
    expect(committed.unborn).toBe(false);
    expect(committed.commits[0]).toMatchObject({ subject: 'Add the home page', author: 'Cubolt Test' });

    await writeFile(path.join(dir, 'index.html'), '<h1>Hello again</h1>\n', 'utf8');
    const modified = await readGitStatus(dir);
    expect(modified.unstaged).toMatchObject([{ path: 'index.html', code: 'M' }]);
    const modifiedDiff = await readGitDiff(dir, 'index.html', false);
    expect(modifiedDiff.diff).toContain('-<h1>Hello</h1>');
    expect(modifiedDiff.diff).toContain('+<h1>Hello again</h1>');

    await stageGitPaths(dir, ['index.html']);
    const cachedDiff = await readGitDiff(dir, 'index.html', true);
    expect(cachedDiff.staged).toBe(true);
    expect(cachedDiff.diff).toContain('+<h1>Hello again</h1>');

    await stageGitPaths(dir);
    await commitGitChanges(dir, 'Update the home page');
    await git(dir, ['mv', 'index.html', 'home.html']);
    const renamed = await readGitStatus(dir);
    expect(renamed.staged[0]).toMatchObject({
      path: 'home.html',
      origPath: 'index.html',
      code: 'R',
      staged: true,
    });
  }, 30_000);

  it('rejects empty commit messages and paths outside the repository', async () => {
    const dir = await tempRepo();
    await writeFile(path.join(dir, 'a.txt'), 'a', 'utf8');
    await expect(commitGitChanges(dir, '   ')).rejects.toThrow(/commit message/i);
    await expect(stageGitPaths(dir, ['../outside.txt'])).rejects.toThrow(/inside the repository/i);
    await expect(readGitDiff(dir, '/etc/passwd')).rejects.toThrow(/Invalid file path/);
    await expect(readGitDiff(dir, 'C:\\Windows\\win.ini')).rejects.toThrow(/Invalid file path/);
    await expect(readGitDiff(dir, '--output=evil')).rejects.toThrow(/Invalid file path/);
  });

  it('clones a local repository into a sibling folder', async () => {
    const source = await tempRepo();
    await writeFile(path.join(source, 'index.html'), '<p>clone me</p>\n', 'utf8');
    await stageGitPaths(source);
    await commitGitChanges(source, 'Initial commit');

    const parent = await tempDir('cubolt-clone-');
    const cloned = await cloneGitRepo(source, parent);
    expect(cloned.name).toBe(path.basename(source));
    expect(cloned.path).toBe(path.join(path.resolve(parent), path.basename(source)));

    const status = await readGitStatus(cloned.path);
    expect(status.isRepo).toBe(true);
    expect(status.branch).toBeTruthy();
    expect(status.commits[0].subject).toBe('Initial commit');
    expect(status.unstaged).toHaveLength(0);

    await expect(cloneGitRepo(source, parent)).rejects.toThrow(/already exists/i);
  }, 20_000);
});

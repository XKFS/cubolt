import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, ReactNode } from 'react';
import { CloseIcon, GitBranchIcon, GitCommitIcon, RefreshIcon } from '../chrome/icons';
import { useGit } from './useGit';
import type { GitController } from './useGit';

export interface GitPanelProps {
  rootPath: string | null;
  rootName: string | null;
  openFolder: () => Promise<boolean>;
  openFolderPath: (folderPath: string) => Promise<boolean>;
  notify: (message: string) => void;
}

function splitPath(value: string): { dir: string; base: string } {
  const cut = value.lastIndexOf('/');
  if (cut < 0) return { dir: '', base: value };
  return { dir: value.slice(0, cut + 1), base: value.slice(cut + 1) };
}

function badgeModifier(code: string): string {
  switch (code) {
    case 'A':
      return 'is-add';
    case 'D':
      return 'is-delete';
    case 'U':
    case '?':
      return 'is-untracked';
    case '!':
      return 'is-conflict';
    case 'R':
    case 'C':
      return 'is-rename';
    default:
      return 'is-modify';
  }
}

interface FileRowProps {
  file: CuboltGitFileChange;
  staged: boolean;
  disabled: boolean;
  onOpen: (file: CuboltGitFileChange, staged: boolean) => void;
  onStage?: (file: CuboltGitFileChange) => void;
  onUnstage?: (file: CuboltGitFileChange) => void;
}

function FileRow({ file, staged, disabled, onOpen, onStage, onUnstage }: FileRowProps) {
  const { dir, base } = splitPath(file.path);
  const modifier = file.conflict ? 'is-conflict' : badgeModifier(file.code);
  return (
    <div className="git-file">
      <button
        type="button"
        className="git-file-main"
        title={
          file.origPath
            ? `${file.origPath} → ${file.path}`
            : staged
              ? `${file.path} (staged) · click to view diff`
              : `${file.path} · click to view diff`
        }
        onClick={() => onOpen(file, staged)}
      >
        <span className={`git-code ${modifier}`} aria-hidden="true">
          {file.code}
        </span>
        <span className="git-file-name">
          {dir ? <span className="git-file-dir">{dir}</span> : null}
          {base}
        </span>
      </button>
      {onStage ? (
        <button
          type="button"
          className="git-row-action"
          title={`Stage ${file.path}`}
          aria-label={`Stage ${file.path}`}
          disabled={disabled}
          onClick={() => onStage(file)}
        >
          +
        </button>
      ) : null}
      {onUnstage ? (
        <button
          type="button"
          className="git-row-action"
          title={`Unstage ${file.path}`}
          aria-label={`Unstage ${file.path}`}
          disabled={disabled}
          onClick={() => onUnstage(file)}
        >
          −
        </button>
      ) : null}
    </div>
  );
}

interface FileSectionProps {
  title: string;
  files: CuboltGitFileChange[];
  staged: boolean;
  busy: boolean;
  actionLabel?: string;
  onActionAll?: () => void;
  onOpen: (file: CuboltGitFileChange, staged: boolean) => void;
  onStageRow?: (file: CuboltGitFileChange) => void;
  onUnstageRow?: (file: CuboltGitFileChange) => void;
}

function FileSection({
  title,
  files,
  staged,
  busy,
  actionLabel,
  onActionAll,
  onOpen,
  onStageRow,
  onUnstageRow,
}: FileSectionProps) {
  if (!files.length) return null;
  return (
    <section className="git-section">
      <div className="git-section-head">
        <span>
          {title} <span className="git-count">{files.length}</span>
        </span>
        {actionLabel && onActionAll ? (
          <button type="button" className="git-link" disabled={busy} onClick={onActionAll}>
            {actionLabel}
          </button>
        ) : null}
      </div>
      <div className="git-list">
        {files.map((file) => (
          <FileRow
            key={`${staged ? 's' : 'w'}:${file.path}`}
            file={file}
            staged={staged}
            disabled={busy}
            onOpen={onOpen}
            onStage={onStageRow}
            onUnstage={onUnstageRow}
          />
        ))}
      </div>
    </section>
  );
}

function DiffModal({ result, onClose }: { result: CuboltGitDiffResult; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const lines = result.diff.split(/\r?\n/);
  return (
    <div
      className="git-diff-backdrop"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="git-diff-dialog" role="dialog" aria-modal="true" aria-label={`Diff for ${result.path}`}>
        <header className="git-diff-head">
          <div className="git-diff-title">
            <strong>{result.path}</strong>
            <span className={`git-kind ${result.staged ? 'is-staged' : ''}`}>
              {result.staged ? 'Staged' : 'Working tree'}
            </span>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button git-diff-close"
            aria-label="Close diff"
            title="Close diff (Esc)"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </header>
        <pre className="git-diff-body">
          {lines.map((line, index) => {
            let className = 'git-diff-line';
            if (line.startsWith('+++') || line.startsWith('---')) className += ' is-meta';
            else if (line.startsWith('@@')) className += ' is-hunk';
            else if (line.startsWith('diff --git') || line.startsWith('index ')) className += ' is-meta';
            else if (line.startsWith('+')) className += ' is-add';
            else if (line.startsWith('-')) className += ' is-del';
            return (
              <span key={index} className={className}>
                {line || ' '}
                {'\n'}
              </span>
            );
          })}
        </pre>
      </div>
    </div>
  );
}

function CloneForm({ git, inputRef }: { git: GitController; inputRef?: React.RefObject<HTMLInputElement | null> }) {
  const [url, setUrl] = useState('');
  const busy = git.busy === 'clone';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!url.trim() || busy) return;
    const ok = await git.clone(url.trim());
    if (ok) setUrl('');
  };

  return (
    <form className="git-clone" onSubmit={(event) => void submit(event)}>
      <label className="git-clone-label" htmlFor="git-clone-url">
        Clone repository
      </label>
      <div className="git-clone-row">
        <input
          ref={inputRef}
          id="git-clone-url"
          type="text"
          value={url}
          placeholder="https://github.com/owner/site.git"
          spellCheck={false}
          autoComplete="off"
          disabled={busy}
          onChange={(event) => setUrl(event.target.value)}
        />
        <button type="submit" className="ghost" disabled={busy || !url.trim()}>
          {busy ? 'Cloning…' : 'Clone'}
        </button>
      </div>
      <small>You will choose where to save the repository.</small>
    </form>
  );
}

function RepoView({
  git,
  status,
  onDiff,
}: {
  git: GitController;
  status: CuboltGitStatus;
  onDiff: (file: CuboltGitFileChange, staged: boolean) => void;
}) {
  const [message, setMessage] = useState('');
  const busy = Boolean(git.busy);
  const stagedCount = status.staged.length;
  const changedCount = status.unstaged.length + status.conflicted.length;
  const canCommit = Boolean(message.trim()) && stagedCount > 0 && !busy;

  const commit = async () => {
    if (!canCommit) return;
    const ok = await git.commit(message);
    if (ok) setMessage('');
  };

  const onCommitKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void commit();
    }
  };

  const totalChanges = stagedCount + changedCount;

  return (
    <>
      <div className="git-repo-head">
        <div className="git-branch-row">
          <span className="git-branch" title={status.detached ? 'Detached HEAD' : 'Current branch'}>
            <GitBranchIcon size={13} />
            <span className="git-branch-name">
              {status.detached
                ? `HEAD @ ${status.branch ?? 'unknown'}`
                : status.branch ?? 'unknown'}
            </span>
            {status.unborn ? <span className="git-tag">no commits</span> : null}
          </span>
          {status.ahead > 0 ? (
            <span className="git-tag is-ahead" title={`${status.ahead} commit(s) ahead`}>
              ↑{status.ahead}
            </span>
          ) : null}
          {status.behind > 0 ? (
            <span className="git-tag is-behind" title={`${status.behind} commit(s) behind`}>
              ↓{status.behind}
            </span>
          ) : null}
          <button
            type="button"
            className="icon-button git-refresh"
            title="Refresh status"
            aria-label="Refresh Git status"
            disabled={busy}
            onClick={() => void git.refresh()}
          >
            <RefreshIcon />
          </button>
        </div>
        {status.upstream ? (
          <div className="git-upstream" title="Upstream branch">
            {status.upstream}
          </div>
        ) : null}
        {status.remotes.length > 0 ? (
          <div className="git-remote-actions">
            <button
              type="button"
              className="ghost"
              disabled={busy || !status.upstream}
              title={status.upstream ? 'Pull from upstream' : 'Set an upstream branch first'}
              onClick={() => void git.pull()}
            >
              {git.busy === 'pull' ? 'Pulling…' : 'Pull'}
            </button>
            <button
              type="button"
              className="ghost"
              disabled={busy || !status.upstream}
              title={status.upstream ? 'Push to upstream' : 'Set an upstream branch first'}
              onClick={() => void git.push()}
            >
              {git.busy === 'push' ? 'Pushing…' : `Push${status.ahead > 0 ? ` ${status.ahead}` : ''}`}
            </button>
          </div>
        ) : null}
      </div>

      <div className="git-commit-box">
        <textarea
          value={message}
          rows={2}
          placeholder="Commit message"
          aria-label="Commit message"
          disabled={busy}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={onCommitKey}
        />
        <div className="git-commit-actions">
          <span className="git-commit-hint">
            {stagedCount > 0
              ? `${stagedCount} file${stagedCount === 1 ? '' : 's'} staged`
              : 'Stage changes to commit'}
          </span>
          <button
            type="button"
            className="primary"
            disabled={!canCommit}
            title="Commit staged changes (Ctrl+Enter)"
            onClick={() => void commit()}
          >
            {git.busy === 'commit' ? 'Committing…' : 'Commit'}
          </button>
        </div>
      </div>

      <div className="git-scroll">
        {totalChanges === 0 ? (
          <div className="git-clean">
            <GitCommitIcon size={16} />
            <span>No changes in the working tree.</span>
          </div>
        ) : null}

        <FileSection
          title="Conflicts"
          files={status.conflicted}
          staged={false}
          busy={busy}
          onOpen={onDiff}
          onStageRow={(file) => void git.stage([file.path])}
        />

        <FileSection
          title="Staged changes"
          files={status.staged}
          staged
          busy={busy}
          actionLabel={status.staged.length > 1 ? 'Unstage all' : undefined}
          onActionAll={() => void git.unstage()}
          onOpen={onDiff}
          onUnstageRow={(file) => void git.unstage([file.path])}
        />

        <FileSection
          title="Changes"
          files={status.unstaged}
          staged={false}
          busy={busy}
          actionLabel={status.unstaged.length > 1 ? 'Stage all' : undefined}
          onActionAll={() => void git.stage()}
          onOpen={onDiff}
          onStageRow={(file) => void git.stage([file.path])}
        />

        {status.commits.length > 0 ? (
          <section className="git-section git-commits">
            <div className="git-section-head">
              <span>Recent commits</span>
            </div>
            <div className="git-commit-list">
              {status.commits.slice(0, 6).map((commit) => (
                <div className="git-commit-row" key={commit.hash} title={`${commit.author} · ${commit.date}`}>
                  <span className="git-commit-hash">{commit.hash}</span>
                  <span className="git-commit-subject">{commit.subject}</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}

export function GitPanel({
  rootPath,
  rootName,
  openFolder,
  openFolderPath,
  notify,
}: GitPanelProps) {
  const git = useGit({ rootPath, notify, openFolderPath });
  const [diff, setDiff] = useState<CuboltGitDiffResult | null>(null);
  const [diffPending, setDiffPending] = useState<string | null>(null);
  const cloneInput = useRef<HTMLInputElement | null>(null);

  // A different folder invalidates any open diff.
  useEffect(() => {
    setDiff(null);
    setDiffPending(null);
  }, [rootPath]);

  const openDiff = useCallback(
    async (file: CuboltGitFileChange, staged: boolean) => {
      const key = `${staged ? 's' : 'w'}:${file.path}`;
      setDiffPending(key);
      const result = await git.readDiff(file.path, staged);
      setDiffPending(null);
      if (result) setDiff(result);
    },
    [git],
  );

  if (!git.available) {
    return (
      <div className="git-panel">
        <div className="git-head">
          <span className="git-head-title">
            <GitBranchIcon size={13} /> Source Control
          </span>
        </div>
        <div className="git-empty">
          <p>Source control is available in the Cubolt desktop app.</p>
        </div>
      </div>
    );
  }

  const status = git.status;
  const busy = Boolean(git.busy);

  let body: ReactNode;
  if (!rootPath) {
    body = (
      <div className="git-empty">
        <p>Open a folder or clone a repository to use source control.</p>
        <div className="git-empty-actions">
          <button type="button" className="ghost" disabled={busy} onClick={() => void openFolder()}>
            Open Folder…
          </button>
        </div>
        <CloneForm git={git} inputRef={cloneInput} />
      </div>
    );
  } else if (!status && git.loading) {
    body = <div className="git-empty">Checking repository…</div>;
  } else if (status && !status.isRepo) {
    body = (
      <div className="git-empty">
        <p>
          <strong>{rootName ?? 'This folder'}</strong> is not a Git repository yet.
        </p>
        <div className="git-empty-actions">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void git.init()}
          >
            {git.busy === 'init' ? 'Initializing…' : 'Initialize Repository'}
          </button>
        </div>
        <CloneForm git={git} inputRef={cloneInput} />
      </div>
    );
  } else if (status?.isRepo) {
    body = <RepoView git={git} status={status} onDiff={(file, staged) => void openDiff(file, staged)} />;
  } else {
    body = <div className="git-empty">No repository loaded.</div>;
  }

  return (
    <div className="git-panel">
      <div className="git-head">
        <span className="git-head-title" title={status?.repoRoot ?? rootPath ?? undefined}>
          <GitBranchIcon size={13} /> Source Control
        </span>
        {rootPath ? (
          <span className="git-root" title={status?.repoRoot ?? rootPath}>
            {rootName ?? ''}
          </span>
        ) : null}
      </div>

      {git.error ? (
        <div className="git-error" role="alert">
          <span>{git.error}</span>
          <button
            type="button"
            className="icon-button"
            aria-label="Dismiss Git error"
            onClick={git.clearError}
          >
            <CloseIcon />
          </button>
        </div>
      ) : null}

      {body}

      {diff ? <DiffModal result={diff} onClose={() => setDiff(null)} /> : null}
      {diffPending && !diff ? <div className="git-diff-pending">Loading diff…</div> : null}
    </div>
  );
}

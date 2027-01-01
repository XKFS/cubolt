import { useCallback, useEffect, useRef, useState } from 'react';
import { CubeMark } from '../chrome/icons';
import { checkForUpdates } from './updates';
import type { UpdateCheckResult } from './updates';

export interface RuntimeVersions {
  electron: string;
  chrome: string;
  node: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  appVersion: string;
  isDesktop: boolean;
  platform?: string;
  runtimeVersions?: RuntimeVersions | null;
}

type CheckStatus = 'idle' | 'checking' | 'done' | 'error';

/** In-app About dialog: version/build info, project links, and update check. */
export function AboutDialog({
  open,
  onClose,
  appVersion,
  isDesktop,
  platform,
  runtimeVersions,
}: Props) {
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [error, setError] = useState('');
  const runId = useRef(0);

  const runCheck = useCallback(async () => {
    const currentRun = runId.current + 1;
    runId.current = currentRun;
    setStatus('checking');
    setError('');
    setResult(null);

    try {
      const next = await checkForUpdates(appVersion);
      if (runId.current !== currentRun) return;
      setResult(next);
      setStatus('done');
    } catch (cause) {
      if (runId.current !== currentRun) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus('error');
    }
  }, [appVersion]);

  useEffect(() => {
    if (open) return;
    runId.current += 1;
    setStatus('idle');
    setResult(null);
    setError('');
  }, [open]);

  const close = useCallback(() => onClose(), [onClose]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  if (!open) return null;

  const busy = status === 'checking';

  return (
    <div
      className="publish-backdrop about-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="publish-dialog about-dialog"
        data-ready="true"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
      >
        <header className="publish-head">
          <h2 id="about-title">About Cubolt</h2>
          <button type="button" className="publish-close" onClick={close} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="publish-body about-body">
          <section className="about-hero">
            <span className="about-mark" aria-hidden="true">
              <CubeMark size={32} />
            </span>
            <div className="about-hero-copy">
              <div className="about-title-row">
                <strong>Cubolt</strong>
                <span className="about-version">v{appVersion}</span>
              </div>
              <p>Website editor for designing pages visually or editing HTML and CSS directly.</p>
            </div>
          </section>

          <dl className="about-facts">
            <div>
              <dt>Edition</dt>
              <dd>{isDesktop ? 'Desktop app' : 'Web preview'}</dd>
            </div>
            <div>
              <dt>Platform</dt>
              <dd>{platformLabel(isDesktop, platform)}</dd>
            </div>
            {runtimeVersions && (
              <div className="about-fact-wide">
                <dt>Runtime</dt>
                <dd>
                  Electron {runtimeVersions.electron} · Chromium {runtimeVersions.chrome} · Node{' '}
                  {runtimeVersions.node}
                </dd>
              </div>
            )}
          </dl>

          <section className="about-updates" aria-live="polite">
            <div className="about-updates-head">
              <strong>Updates</strong>
              <button
                type="button"
                className="ghost about-check"
                onClick={() => void runCheck()}
                disabled={busy}
              >
                {busy ? 'Checking…' : 'Check for updates'}
              </button>
            </div>

            {status === 'error' && (
              <p className="about-status about-status--error">{error}</p>
            )}

            {status === 'done' && result?.status === 'up-to-date' && (
              <p className="about-status">
                You're up to date — v{result.latestVersion} is the latest version.
              </p>
            )}

            {status === 'done' && result?.status === 'no-releases' && (
              <p className="about-status">
                No releases have been published yet. You're likely running a development build.
              </p>
            )}

            {status === 'done' && result?.status === 'update-available' && (
              <div className="about-update-card">
                <p>
                  <strong>Cubolt v{result.latestVersion} is available</strong>{' '}
                  <span>You have v{result.currentVersion}.</span>
                </p>
                <small>
                  {result.releaseName}
                  {result.publishedAt ? ` · ${formatDate(result.publishedAt)}` : ''}
                </small>
                {result.notes && <p className="about-notes">{truncate(result.notes)}</p>}
                <a
                  className="about-download"
                  href={result.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open release and download
                </a>
              </div>
            )}
          </section>

          <footer className="about-footer">
            <span>© 2026 XKFS</span>
            <button type="button" className="ghost" onClick={close}>
              Close
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}

function platformLabel(isDesktop: boolean, platform?: string): string {
  if (!isDesktop) return 'Web browser';
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return platform || 'Desktop';
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function truncate(value: string, limit = 320): string {
  const collapsed = value.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  if (collapsed.length <= limit) return collapsed;
  return `${collapsed.slice(0, limit).trimEnd()}…`;
}

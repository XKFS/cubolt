import { useCallback, useEffect, useState } from 'react';
import {
  EXPORT_FORMATS,
  getExportFormat,
  previewExportFiles,
} from '../editor/export-formats';
import type { ExportFormatId, ExportPageSummary } from '../editor/export-formats';
import type { ExportOutcome } from './useDesktopProject';

interface Props {
  open: boolean;
  onClose: () => void;
  pages: ExportPageSummary[];
  suggestedName: string;
  /** Format preselected each time the dialog opens. */
  defaultFormat?: ExportFormatId;
  exportSite: (format: ExportFormatId) => Promise<ExportOutcome | null>;
}

type Status = 'idle' | 'exporting' | 'done' | 'error';

/**
 * Export the current site in a chosen format. Mirrors the Publish dialog:
 * pick a target tab, see what it writes, then export into a file or folder.
 */
export function ExportDialog({
  open,
  onClose,
  pages,
  suggestedName,
  defaultFormat = 'single-html',
  exportSite,
}: Props) {
  const [activeFormat, setActiveFormat] = useState<ExportFormatId>(defaultFormat);
  const [status, setStatus] = useState<Status>('idle');
  const [result, setResult] = useState<ExportOutcome | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveFormat(defaultFormat);
    setStatus('idle');
    setResult(null);
    setError('');
  }, [open, defaultFormat]);

  const close = useCallback(() => {
    if (status === 'exporting') return;
    onClose();
  }, [onClose, status]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  if (!open) return null;

  const format = getExportFormat(activeFormat);
  const files = previewExportFiles(activeFormat, pages, suggestedName);
  const pageCount = pages.length;
  const busy = status === 'exporting';

  const switchFormat = (id: ExportFormatId) => {
    if (busy || id === activeFormat) return;
    setActiveFormat(id);
    setResult(null);
    setError('');
    setStatus('idle');
  };

  const submit = async () => {
    setError('');
    setResult(null);
    setStatus('exporting');

    try {
      const outcome = await exportSite(activeFormat);
      if (!outcome) {
        setStatus('idle');
        return;
      }
      setResult(outcome);
      setStatus('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus('error');
    }
  };

  return (
    <div
      className="publish-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="publish-dialog export-dialog"
        data-ready="true"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
      >
        <header className="publish-head">
          <div>
            <h2 id="export-title">Export</h2>
            {pageCount > 1 && <p>{pageCount} pages</p>}
          </div>
          <button
            type="button"
            className="publish-close"
            onClick={close}
            disabled={busy}
            aria-label="Close"
          >
            ✕
          </button>
        </header>

        <div className="publish-body">
          <div className="publish-tabs" role="tablist" aria-label="Export format">
            {EXPORT_FORMATS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === activeFormat}
                data-format={item.id}
                className={`publish-tab ${item.id === activeFormat ? 'is-active' : ''}`}
                onClick={() => switchFormat(item.id)}
                disabled={busy}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>

          <div className="publish-target">
            <div>
              <strong>{format.label}</strong>
              <p>{format.description}</p>
            </div>
            <span className="publish-kind is-direct">{format.kind}</span>
          </div>

          <div className="export-output">
            <div className="export-output-head">
              <span>Output files</span>
              <span>
                {files.length} {files.length === 1 ? 'file' : 'files'}
              </span>
            </div>
            <ul className="export-files">
              {files.map((file) => (
                <li key={file}>
                  <code>{file}</code>
                </li>
              ))}
            </ul>
            <small>{hintFor(activeFormat, pageCount)}</small>
          </div>

          <div className="publish-actions">
            <button type="button" className="ghost" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => void submit()}
              disabled={busy || !pages.length}
            >
              {busy ? 'Exporting…' : result ? 'Export again' : 'Export'}
            </button>
          </div>

          {error && <p className="publish-error">{error}</p>}

          {result && (
            <div className="publish-result">
              <p>
                {result.downloaded
                  ? `Downloaded ${result.files} ${result.files === 1 ? 'file' : 'files'}.`
                  : `Exported ${result.files} ${result.files === 1 ? 'file' : 'files'} to ${result.filePath}`}
              </p>
              <small>
                {result.pageCount > 1
                  ? `${result.pageCount} pages included.`
                  : '1 page included.'}
              </small>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function hintFor(format: ExportFormatId, pageCount: number): string {
  if (format === 'single-html') {
    return pageCount > 1
      ? 'Every page is self-contained. The export writes them into the folder you choose.'
      : 'You choose the file name and folder in the save dialog.';
  }
  if (format === 'html-css') {
    return 'styles.css sits at the folder root; every page links to it with a relative path.';
  }
  if (format === 'nextjs') {
    return 'Run npm install, then npm run dev. Each route lives at its own app/ folder.';
  }
  const base = 'Run npm install, then npm run dev.';
  if (pageCount <= 1) return base;
  if (format === 'angular') {
    return `${base} Angular Router uses history mode — configure your host to fall back to index.html.`;
  }
  return `${base} Routes use history mode — configure your host to fall back to index.html.`;
}

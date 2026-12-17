import { useEffect, useMemo, useRef, useState } from 'react';
import { CubeMark, FileIcon, FolderIcon } from '../chrome/icons';
import type { CaptureResult } from '../desktop/useDesktopProject';
import type { SiteTemplate } from './templates';
import { SITE_TEMPLATES } from './templates';
import type { RecentItemsState } from './useRecentItems';
import {
  ArrowRightIcon,
  ClockIcon,
  CloseSmallIcon,
  CodeIcon,
  ExternalIcon,
  FolderOpenIcon,
  GlobeIcon,
  GridIcon,
  ListIcon,
  PinIcon,
  RefreshIcon,
  SearchIcon,
} from './home-icons';

export interface HomeScreenProps {
  isDesktop: boolean;
  appVersion: string;
  folderName: string | null;
  hasProject: boolean;
  projectName: string;
  projectDirty: boolean;
  recent: RecentItemsState;
  onResumeProject: () => void;
  onNewProject: () => void;
  onOpenProject: () => void;
  onOpenFolder: () => void;
  onImportHtml: () => void;
  onOpenRecent: (item: CuboltRecentItem) => void;
  onCaptureSite: (
    url: string,
    onProgress: (message: string) => void,
    options?: { rendered?: boolean },
  ) => Promise<CaptureResult>;
  onCreateTemplate: (template: SiteTemplate) => Promise<boolean>;
}

type Filter = 'all' | CuboltRecentItemKind;
type Sort = 'recent' | 'name' | 'type';
type Layout = 'grid' | 'list';

const LAST_CLONE_KEY = 'cubolt:home:last-clone:v1';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'project', label: 'Projects' },
  { id: 'page', label: 'Pages' },
  { id: 'folder', label: 'Folders' },
];

const KIND_LABEL: Record<CuboltRecentItemKind, string> = {
  project: 'Project',
  page: 'Page',
  folder: 'Folder',
};

const KIND_ORDER: Record<CuboltRecentItemKind, number> = {
  project: 0,
  folder: 1,
  page: 2,
};

function readLastClone(): string {
  try {
    return localStorage.getItem(LAST_CLONE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function HomeScreen(props: HomeScreenProps) {
  const { recent } = props;

  const [url, setUrl] = useState(readLastClone);
  const [cloning, setCloning] = useState(false);
  const [progress, setProgress] = useState('');
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [cloneNotice, setCloneNotice] = useState<string | null>(null);
  const [busyTemplate, setBusyTemplate] = useState<string | null>(null);
  const [rendered, setRendered] = useState(true);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('recent');
  const [layout, setLayout] = useState<Layout>(() => {
    try {
      return localStorage.getItem('cubolt:home:layout:v2') === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });

  const urlInput = useRef<HTMLInputElement>(null);
  const cloneCard = useRef<HTMLFormElement>(null);
  const cloningRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem('cubolt:home:layout:v2', layout);
    } catch {
      // Optional preference.
    }
  }, [layout]);

  useEffect(() => {
    try {
      if (url.trim()) localStorage.setItem(LAST_CLONE_KEY, url);
      else localStorage.removeItem(LAST_CLONE_KEY);
    } catch {
      // Remembering the last URL is a convenience only.
    }
  }, [url]);

  const startClone = async (target: string) => {
    if (!target.trim() || cloningRef.current) return;
    cloningRef.current = true;
    setCloning(true);
    setCloneError(null);
    setCloneNotice(null);
    setProgress('Starting…');
    try {
      const result = await props.onCaptureSite(target, setProgress, { rendered });
      if (!result.ok && result.error) {
        setCloneError(result.error);
        cloneCard.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (result.ok) {
        if (result.fallbackReason) {
          setCloneNotice(
            `Rendered capture failed (${result.fallbackReason}). The static HTML was used instead.`,
          );
        }
      }
    } catch (cause) {
      setCloneError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      cloningRef.current = false;
      setCloning(false);
      setProgress('');
    }
  };

  const createTemplate = async (template: SiteTemplate) => {
    if (busyTemplate) return;
    setBusyTemplate(template.id);
    try {
      await props.onCreateTemplate(template);
    } finally {
      setBusyTemplate(null);
    }
  };

  const counts = useMemo(() => {
    const base: Record<Filter, number> = { all: recent.items.length, project: 0, page: 0, folder: 0 };
    for (const item of recent.items) base[item.kind] += 1;
    return base;
  }, [recent.items]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = recent.items.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      if (!needle) return true;
      return item.label.toLowerCase().includes(needle) || item.detail.toLowerCase().includes(needle);
    });

    list.sort((a, b) => {
      const pin = Number(recent.isPinned(b)) - Number(recent.isPinned(a));
      if (pin !== 0) return pin;

      if (sort === 'name') return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
      if (sort === 'type') {
        const kind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
        if (kind !== 0) return kind;
        return a.label.localeCompare(b.label);
      }

      if (a.exists !== b.exists) return a.exists ? -1 : 1;
      return (b.mtimeMs ?? 0) - (a.mtimeMs ?? 0);
    });

    return list;
  }, [recent, query, filter, sort]);

  const openRecent = (item: CuboltRecentItem) => {
    props.onOpenRecent(item);
  };

  return (
    <div className="home-screen">
      <div className="home-scroll">
        <div className="home-inner">
          {!props.isDesktop && (
            <div className="home-note">
              The browser preview can edit documents. Recent work, folders and website cloning need the desktop app.
            </div>
          )}

          <section className="clone-section" aria-label="Start from a website">
            <div className="clone-head">
              <div>
                <h2>Start from a website</h2>
                <p>Capture a rendered page and edit it visually.</p>
              </div>
            </div>

            <form
              ref={cloneCard}
              className={`clone-bar ${cloning ? 'is-busy' : ''}`}
              onSubmit={(event) => {
                event.preventDefault();
                void startClone(url);
              }}
            >
              <span className="clone-bar-icon" aria-hidden>
                <GlobeIcon size={15} />
              </span>
              <label className="home-sr-only" htmlFor="home-clone-url">
                Website URL
              </label>
              <input
                id="home-clone-url"
                ref={urlInput}
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  if (cloneError) setCloneError(null);
                  if (cloneNotice) setCloneNotice(null);
                }}
                placeholder="Paste a public URL — captured as it renders"
                spellCheck={false}
                autoComplete="off"
                disabled={cloning || !props.isDesktop}
              />
              {url && !cloning && (
                <button
                  type="button"
                  className="clone-clear"
                  aria-label="Clear URL"
                  onClick={() => {
                    setUrl('');
                    urlInput.current?.focus();
                  }}
                >
                  <CloseSmallIcon />
                </button>
              )}
              <button
                className="home-btn home-btn--primary clone-submit"
                type="submit"
                disabled={!url.trim() || cloning || !props.isDesktop}
              >
                {cloning ? (
                  <>
                    <span className="home-spinner" />
                    Capturing
                  </>
                ) : (
                  'Capture'
                )}
              </button>
            </form>

            <label className="clone-mode">
              <input
                type="checkbox"
                checked={rendered}
                disabled={cloning || !props.isDesktop}
                onChange={(event) => setRendered(event.target.checked)}
              />
              <span>
                Render the page first <em>(recommended)</em>
              </span>
            </label>

            <p className={`clone-note ${cloneError ? 'is-error' : ''}`} role="status" aria-live="polite">
              {cloneError ? (
                <>
                  <strong>Capture failed.</strong> {cloneError}
                </>
              ) : cloning ? (
                progress || 'Working…'
              ) : cloneNotice ? (
                cloneNotice
              ) : !props.isDesktop ? (
                'Rendered capture runs in the desktop app so frameworks can hydrate without browser CORS limits.'
              ) : rendered ? (
                'The rendered page opens as an unsaved project. Scripts, trackers, frames and host toolbars are removed.'
              ) : (
                'Static HTML is fetched without rendering. React, Vue and Angular content may be missing.'
              )}
            </p>
          </section>

          <div className="home-grid">
            <aside className="home-side">
              <section className="home-panel">
                <header className="home-panel-head">
                  <h2>Start</h2>
                </header>

                <div className="start-list">
                  {props.hasProject && (
                    <button className="start-row start-row--resume" onClick={props.onResumeProject}>
                      <span className="start-icon" aria-hidden>
                        <CubeMark size={16} />
                      </span>
                      <span className="start-copy">
                        <strong>Resume “{props.projectName}”</strong>
                        <small>{props.projectDirty ? 'Unsaved changes are waiting' : 'Continue where you left off'}</small>
                      </span>
                      <ArrowRightIcon />
                    </button>
                  )}

                  <button className="start-row" onClick={props.onImportHtml} disabled={!props.isDesktop}>
                    <span className="start-icon" aria-hidden>
                      <CodeIcon />
                    </span>
                    <span className="start-copy">
                      <strong>Import HTML page</strong>
                      <small>Bring a page and its local CSS</small>
                    </span>
                  </button>

                  <button className="start-row" onClick={props.onOpenFolder} disabled={!props.isDesktop}>
                    <span className="start-icon" aria-hidden>
                      <FolderOpenIcon />
                    </span>
                    <span className="start-copy">
                      <strong>Open folder</strong>
                      <small>{props.folderName ? `Current: ${props.folderName}` : 'Browse and edit files'}</small>
                    </span>
                    <kbd>Ctrl+Shift+O</kbd>
                  </button>

                  <button className="start-row" onClick={props.onOpenProject} disabled={!props.isDesktop}>
                    <span className="start-icon" aria-hidden>
                      <CubeMark size={16} />
                    </span>
                    <span className="start-copy">
                      <strong>Open .cubolt project</strong>
                      <small>Pick up a saved document</small>
                    </span>
                    <kbd>Ctrl+O</kbd>
                  </button>
                </div>
              </section>

              <section className="home-panel">
                <header className="home-panel-head">
                  <h2>Templates</h2>
                  <span className="home-panel-meta">{SITE_TEMPLATES.length}</span>
                </header>

                <div className="template-list">
                  {SITE_TEMPLATES.map((template) => (
                    <button
                      key={template.id}
                      className="template-row"
                      onClick={() => void createTemplate(template)}
                      disabled={Boolean(busyTemplate)}
                    >
                      <span className="template-thumb" aria-hidden>
                        <i className="th-bar" />
                        <i className="th-line" />
                        <i className="th-line is-short" />
                      </span>
                      <span className="template-row-copy">
                        <strong>{template.name}</strong>
                        <small>{template.tag}</small>
                      </span>
                      <span className="template-row-go">
                        {busyTemplate === template.id ? <span className="home-spinner is-neutral" /> : <ArrowRightIcon />}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </aside>

            <section className="home-panel home-recent" aria-labelledby="home-recent-title">
              <header className="recent-head">
                <div className="recent-head-top">
                  <div className="recent-head-title">
                    <h2 id="home-recent-title">Recent work</h2>
                    <span className="recent-count">{recent.items.length}</span>
                  </div>

                  <div className="recent-tools">
                    <label className="recent-search">
                      <SearchIcon />
                      <span className="home-sr-only">Filter recent work</span>
                      <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Filter"
                        aria-label="Filter recent work"
                      />
                    </label>

                    <select
                      className="recent-sort"
                      value={sort}
                      onChange={(event) => setSort(event.target.value as Sort)}
                      aria-label="Sort recent work"
                    >
                      <option value="recent">Last modified</option>
                      <option value="name">Name</option>
                      <option value="type">Type</option>
                    </select>

                    <div className="recent-layout" role="group" aria-label="Layout">
                      <button
                        className={layout === 'grid' ? 'active' : ''}
                        onClick={() => setLayout('grid')}
                        title="Grid"
                        aria-label="Grid layout"
                        aria-pressed={layout === 'grid'}
                      >
                        <GridIcon />
                      </button>
                      <button
                        className={layout === 'list' ? 'active' : ''}
                        onClick={() => setLayout('list')}
                        title="List"
                        aria-label="List layout"
                        aria-pressed={layout === 'list'}
                      >
                        <ListIcon />
                      </button>
                    </div>

                    <button
                      className="recent-refresh"
                      onClick={() => void recent.refresh()}
                      title="Refresh recents"
                      aria-label="Refresh recents"
                      disabled={recent.loading}
                    >
                      <RefreshIcon />
                    </button>
                  </div>
                </div>

                <div className="recent-subhead">
                  <div className="recent-filters" role="group" aria-label="Filter recent work by type">
                    {FILTERS.map((entry) => (
                      <button
                        key={entry.id}
                        aria-pressed={filter === entry.id}
                        className={filter === entry.id ? 'active' : ''}
                        onClick={() => setFilter(entry.id)}
                      >
                        {entry.label}
                        <span>{counts[entry.id]}</span>
                      </button>
                    ))}
                  </div>

                  {recent.items.length > 0 && (
                    <button className="recent-clear" onClick={() => void recent.clear()}>
                      Clear history
                    </button>
                  )}
                </div>
              </header>

              {recent.error && <div className="recent-error">{recent.error}</div>}

              {visible.length > 0 ? (
                <div className={`recent-grid ${layout === 'list' ? 'is-list' : ''}`}>
                  {visible.map((item) => {
                    const pinned = recent.isPinned(item);
                    return (
                      <article
                        key={`${item.kind}:${item.id}`}
                        className={`recent-card kind-${item.kind} ${pinned ? 'is-pinned' : ''} ${item.exists ? '' : 'is-missing'}`}
                        title={item.id}
                      >
                        <button
                          type="button"
                          className="recent-open"
                          onClick={() => openRecent(item)}
                          aria-label={`Open ${item.label}`}
                        />

                        <span className="recent-glyph" aria-hidden>
                          {item.kind === 'project' ? (
                            <CubeMark size={17} />
                          ) : item.kind === 'page' ? (
                            <FileIcon />
                          ) : (
                            <FolderIcon />
                          )}
                        </span>

                        <span className="recent-body">
                          <span className="recent-title">{item.label}</span>
                          <span className="recent-detail">{item.detail}</span>
                        </span>

                        <span className="recent-meta">
                          {!item.exists && <span className="recent-missing">Missing</span>}
                          <span className="recent-kind">{KIND_LABEL[item.kind]}</span>
                          <span className="recent-time">
                            <ClockIcon />
                            {relativeTime(item.mtimeMs)}
                          </span>
                        </span>

                        <span className="recent-actions">
                          <button
                            type="button"
                            className={`recent-action ${pinned ? 'is-pinned' : ''}`}
                            title={pinned ? 'Unpin' : 'Pin to top'}
                            aria-label={pinned ? 'Unpin' : 'Pin to top'}
                            onClick={(event) => {
                              event.stopPropagation();
                              recent.togglePin(item);
                            }}
                          >
                            <PinIcon filled={pinned} />
                          </button>
                          <button
                            type="button"
                            className="recent-action"
                            title="Show in Explorer"
                            aria-label="Show in Explorer"
                            onClick={(event) => {
                              event.stopPropagation();
                              void window.cuboltDesktop?.revealPath(item.id);
                            }}
                          >
                            <ExternalIcon />
                          </button>
                          <button
                            type="button"
                            className="recent-action is-danger"
                            title="Remove from recents"
                            aria-label="Remove from recents"
                            onClick={(event) => {
                              event.stopPropagation();
                              void recent.remove(item);
                            }}
                          >
                            <CloseSmallIcon />
                          </button>
                        </span>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="recent-empty">
                  {recent.loading ? (
                    <>
                      <span className="home-spinner is-neutral" />
                      <h3>Reading your recent work</h3>
                      <p>Projects, pages and folders will appear here.</p>
                    </>
                  ) : recent.items.length === 0 ? (
                    <>
                      <span className="recent-empty-icon" aria-hidden>
                        <ClockIcon />
                      </span>
                      <h3>Nothing here yet</h3>
                      <p>Open a project, import a page or open a folder. The last 50 items show up here.</p>
                      <div className="recent-empty-actions">
                        <button className="home-btn home-btn--primary" onClick={props.onNewProject}>
                          Create a project
                        </button>
                        <button className="home-btn" onClick={props.onOpenFolder} disabled={!props.isDesktop}>
                          Open a folder
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="recent-empty-icon" aria-hidden>
                        <SearchIcon />
                      </span>
                      <h3>No matches</h3>
                      <p>Try another filter or clear the search.</p>
                      <button
                        className="home-btn"
                        onClick={() => {
                          setQuery('');
                          setFilter('all');
                        }}
                      >
                        Show everything
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>
          </div>

          <footer className="home-foot">
            <span>
              Cubolt {props.appVersion}
              {props.isDesktop ? ' · Desktop' : ' · Web preview'}
            </span>
            <div className="home-shortcuts">
              <span>
                <kbd>Ctrl</kbd>
                <kbd>N</kbd> New
              </span>
              <span>
                <kbd>Ctrl</kbd>
                <kbd>O</kbd> Open
              </span>
              <span>
                <kbd>Ctrl</kbd>
                <kbd>⇧</kbd>
                <kbd>H</kbd> Manager
              </span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}

function relativeTime(mtimeMs?: number): string {
  if (!mtimeMs) return 'unknown';
  const diff = Date.now() - mtimeMs;
  if (diff < 45_000) return 'just now';
  if (diff < 3_600_000) return `${Math.max(1, Math.round(diff / 60_000))}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.round(diff / 86_400_000)}d ago`;
  return new Date(mtimeMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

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

function thumbTone(index: number): number {
  return (index % 4) + 1;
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
    setProgress('Starting...');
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
          <header className="home-head home-hero">
            <h1>What are we building?</h1>
            <p>Paste a public URL to capture, start from a template, or reopen recent work.</p>
          </header>

          {!props.isDesktop && (
            <div className="cb-note home-browser-note">
              <GlobeIcon />
              <span>
                The browser preview can edit documents. Recent work, folders and website cloning
                need the desktop app.
              </span>
            </div>
          )}

          <section className="cb-panel" aria-label="Start from a website">
            <div className="cb-panel__head home-capture-head">
              <span className="cb-panel__title">Start from a website</span>
              <span className="cb-hint cb-push">Capture a rendered page and edit it visually</span>
            </div>
            <div className="cb-panel__pad">
              <form
                ref={cloneCard}
                className={`home-capture-bar ${cloning ? 'is-busy' : ''}`}
                onSubmit={(event) => {
                  event.preventDefault();
                  void startClone(url);
                }}
              >
                <div className="clone-field cb-field cb-field--lg cb-grow">
                  <span className="cb-affix" aria-hidden>
                    <GlobeIcon size={15} />
                  </span>
                  <label className="sr-only" htmlFor="home-clone-url">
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
                    placeholder="Paste a public URL - captured as it renders"
                    spellCheck={false}
                    autoComplete="off"
                    disabled={cloning || !props.isDesktop}
                  />
                  {url && !cloning && (
                    <button
                      type="button"
                      className="cb-iconbtn cb-iconbtn--sm"
                      aria-label="Clear URL"
                      onClick={() => {
                        setUrl('');
                        urlInput.current?.focus();
                      }}
                    >
                      <CloseSmallIcon />
                    </button>
                  )}
                </div>
                <button
                  className="home-btn home-btn--primary clone-submit home-capture-submit cb-btn cb-btn--primary cb-btn--lg"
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

              <div className="cb-inline">
                <label className="clone-mode cb-check">
                  <input
                    type="checkbox"
                    checked={rendered}
                    disabled={cloning || !props.isDesktop}
                    onChange={(event) => setRendered(event.target.checked)}
                  />
                  <span>
                    Render the page first <em className="cb-hint">(recommended)</em>
                  </span>
                </label>
                <span className="cb-push cb-hint">
                  {props.isDesktop ? 'Rendered capture runs locally' : 'Desktop app only'}
                </span>
              </div>

              <p
                className={`clone-note cb-hint home-clone-note ${cloneError ? 'is-error' : ''}`}
                role="status"
                aria-live="polite"
              >
                {cloneError ? (
                  <>
                    <strong>Capture failed.</strong> {cloneError}
                  </>
                ) : cloning ? (
                  progress || 'Working...'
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
            </div>
          </section>

          <div className="home-grid">
            <aside className="home-side">
              <section className="cb-panel">
                <div className="cb-panel__head">
                  <span className="cb-panel__title">Start</span>
                </div>

                <div className="cb-panel__body">
                  {props.hasProject && (
                    <button className="home-row is-resume" onClick={props.onResumeProject}>
                      <span className="home-row-icon" aria-hidden>
                        <CubeMark size={16} />
                      </span>
                      <span className="home-row-copy">
                        <strong>Resume &ldquo;{props.projectName}&rdquo;</strong>
                        <small>
                          {props.projectDirty ? 'Unsaved changes are waiting' : 'Continue where you left off'}
                        </small>
                      </span>
                      <ArrowRightIcon />
                    </button>
                  )}

                  <button className="home-row" onClick={props.onImportHtml} disabled={!props.isDesktop}>
                    <span className="home-row-icon" aria-hidden>
                      <CodeIcon />
                    </span>
                    <span className="home-row-copy">
                      <strong>Import HTML page</strong>
                      <small>Bring a page and its local CSS</small>
                    </span>
                    <ArrowRightIcon />
                  </button>

                  <button className="home-row" onClick={props.onOpenFolder} disabled={!props.isDesktop}>
                    <span className="home-row-icon" aria-hidden>
                      <FolderOpenIcon />
                    </span>
                    <span className="home-row-copy">
                      <strong>Open folder</strong>
                      <small>{props.folderName ? `Current: ${props.folderName}` : 'Browse and edit files'}</small>
                    </span>
                    <kbd className="cb-kbd">Ctrl+Shift+O</kbd>
                  </button>

                  <button className="home-row" onClick={props.onOpenProject} disabled={!props.isDesktop}>
                    <span className="home-row-icon" aria-hidden>
                      <CubeMark size={16} />
                    </span>
                    <span className="home-row-copy">
                      <strong>Open .cubolt project</strong>
                      <small>Pick up a saved document</small>
                    </span>
                    <kbd className="cb-kbd">Ctrl+O</kbd>
                  </button>
                </div>
              </section>

              <section className="cb-panel">
                <div className="cb-panel__head">
                  <span className="cb-panel__title">Templates</span>
                  <span className="cb-badge">{SITE_TEMPLATES.length}</span>
                </div>

                <div className="cb-panel__body">
                  {SITE_TEMPLATES.map((template, index) => (
                    <button
                      key={template.id}
                      className="template-row home-tpl"
                      onClick={() => void createTemplate(template)}
                      disabled={Boolean(busyTemplate)}
                    >
                      <span
                        className={`home-tpl-thumb home-thumb--${thumbTone(index)}`}
                        aria-hidden
                      />
                      <span className="template-row-copy home-tpl-copy">
                        <strong>{template.name}</strong>
                        <small>{template.tag}</small>
                      </span>
                      <span className="template-row-go home-tpl-go">
                        {busyTemplate === template.id ? (
                          <span className="home-spinner is-neutral" />
                        ) : (
                          <ArrowRightIcon />
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </aside>

            <section className="cb-panel home-recent" aria-labelledby="home-recent-title">
              <header className="cb-panel__head home-recent-head">
                <span className="cb-panel__title" id="home-recent-title">
                  Recent work
                </span>
                <span className="cb-badge">{recent.items.length}</span>

                <div className="cb-field cb-field--sm home-search">
                  <span className="cb-affix" aria-hidden>
                    <SearchIcon />
                  </span>
                  <label className="sr-only" htmlFor="home-recent-filter">
                    Filter recent work
                  </label>
                  <input
                    id="home-recent-filter"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter"
                    aria-label="Filter recent work"
                  />
                </div>

                <select
                  className="cb-select home-sort"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as Sort)}
                  aria-label="Sort recent work"
                >
                  <option value="recent">Last modified</option>
                  <option value="name">Name</option>
                  <option value="type">Type</option>
                </select>

                <div className="home-layout" role="group" aria-label="Layout">
                  <button
                    className={`cb-iconbtn cb-iconbtn--sm ${layout === 'grid' ? 'is-on' : ''}`}
                    onClick={() => setLayout('grid')}
                    title="Grid"
                    aria-label="Grid layout"
                    aria-pressed={layout === 'grid'}
                  >
                    <GridIcon />
                  </button>
                  <button
                    className={`cb-iconbtn cb-iconbtn--sm ${layout === 'list' ? 'is-on' : ''}`}
                    onClick={() => setLayout('list')}
                    title="List"
                    aria-label="List layout"
                    aria-pressed={layout === 'list'}
                  >
                    <ListIcon />
                  </button>
                </div>

                <button
                  className="cb-iconbtn cb-iconbtn--sm cb-push"
                  onClick={() => void recent.refresh()}
                  title="Refresh recents"
                  aria-label="Refresh recents"
                  disabled={recent.loading}
                >
                  <RefreshIcon />
                </button>
              </header>

              <div className="cb-panel__body">
                <div className="cb-inline home-filters">
                  <div className="cb-inline" role="group" aria-label="Filter recent work by type">
                    {FILTERS.map((entry) => (
                      <button
                        key={entry.id}
                        className="cb-chip"
                        aria-pressed={filter === entry.id}
                        onClick={() => setFilter(entry.id)}
                      >
                        {entry.label} {counts[entry.id]}
                      </button>
                    ))}
                  </div>

                  {recent.items.length > 0 && (
                    <button className="cb-btn cb-btn--ghost cb-btn--sm cb-push" onClick={() => void recent.clear()}>
                      Clear history
                    </button>
                  )}
                </div>

                {recent.error && <div className="cb-note home-error">{recent.error}</div>}

                {visible.length > 0 ? (
                  <div className={`home-recent-grid ${layout === 'list' ? 'is-list' : ''}`}>
                    {visible.map((item, index) => {
                      const pinned = recent.isPinned(item);
                      return (
                        <article
                          key={`${item.kind}:${item.id}`}
                          className={`recent-card home-recent-card kind-${item.kind} ${pinned ? 'is-pinned' : ''} ${
                            item.exists ? '' : 'is-missing'
                          }`}
                          title={`${item.id} - ${KIND_LABEL[item.kind]} - ${relativeTime(item.mtimeMs)}`}
                        >
                          <button
                            type="button"
                            className="recent-open home-recent-hit"
                            onClick={() => openRecent(item)}
                            aria-label={`Open ${item.label}`}
                          />

                          <div
                            className={`home-recent-thumb home-thumb--${thumbTone(index)}`}
                            aria-hidden
                          >
                            {item.kind === 'project' ? (
                              <CubeMark size={18} />
                            ) : item.kind === 'page' ? (
                              <FileIcon />
                            ) : (
                              <FolderIcon />
                            )}
                          </div>

                          <div className="home-recent-meta">
                            <span className="home-recent-copy cb-grow">
                              <b className="recent-title">{item.label}</b>
                              <small>{item.detail}</small>
                              <span className="home-recent-when">
                                <ClockIcon />
                                {KIND_LABEL[item.kind]} - {relativeTime(item.mtimeMs)}
                              </span>
                            </span>

                            <span className="home-recent-actions">
                              {!item.exists && <span className="cb-badge">Missing</span>}
                              <button
                                type="button"
                                className={`cb-iconbtn cb-iconbtn--sm ${pinned ? 'is-on' : ''}`}
                                title={pinned ? 'Unpin' : 'Pin to top'}
                                aria-label={pinned ? 'Unpin' : 'Pin to top'}
                                aria-pressed={pinned}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  recent.togglePin(item);
                                }}
                              >
                                <PinIcon filled={pinned} />
                              </button>
                              <button
                                type="button"
                                className="cb-iconbtn cb-iconbtn--sm"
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
                                className="cb-iconbtn cb-iconbtn--sm"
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
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="cb-empty home-empty">
                    {recent.loading ? (
                      <>
                        <span className="home-spinner is-neutral" />
                        <b>Reading your recent work</b>
                        <p>Projects, pages and folders will appear here.</p>
                      </>
                    ) : recent.items.length === 0 ? (
                      <>
                        <span className="home-empty-icon" aria-hidden>
                          <ClockIcon />
                        </span>
                        <b>Nothing here yet</b>
                        <p>Open a project, import a page or open a folder. The last 50 items show up here.</p>
                        <div className="cb-inline cb-center home-empty-actions">
                          <button className="home-btn home-btn--primary cb-btn cb-btn--primary" onClick={props.onNewProject}>
                            Create a project
                          </button>
                          <button
                            className="home-btn cb-btn"
                            onClick={props.onOpenFolder}
                            disabled={!props.isDesktop}
                          >
                            Open a folder
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="home-empty-icon" aria-hidden>
                          <SearchIcon />
                        </span>
                        <b>No matches</b>
                        <p>Try another filter or clear the search.</p>
                        <button
                          className="home-btn cb-btn"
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
              </div>
            </section>
          </div>

          <footer className="home-foot">
            <span className="home-foot-version">
              Cubolt {props.appVersion} - {props.isDesktop ? 'Desktop' : 'Web preview'}
            </span>
            <span>
              <kbd className="cb-kbd">Ctrl</kbd>
              <kbd className="cb-kbd">N</kbd> New
            </span>
            <span>
              <kbd className="cb-kbd">Ctrl</kbd>
              <kbd className="cb-kbd">O</kbd> Open
            </span>
            <span>
              <kbd className="cb-kbd">Ctrl</kbd>
              <kbd className="cb-kbd">Shift</kbd>
              <kbd className="cb-kbd">O</kbd> Open folder
            </span>
            <span className="cb-push">
              <kbd className="cb-kbd">Ctrl</kbd>
              <kbd className="cb-kbd">Shift</kbd>
              <kbd className="cb-kbd">H</kbd> Project manager
            </span>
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

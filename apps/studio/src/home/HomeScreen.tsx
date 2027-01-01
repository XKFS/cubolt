import { useEffect, useMemo, useRef, useState } from 'react';
import { CubeMark, FileIcon, FolderIcon } from '../chrome/icons';
import type { CaptureResult } from '../desktop/useDesktopProject';
import type { ExportFormatId } from '../editor/export-formats';
import type { PaneId, ProjectStarter, StarterId } from './project-starters';
import { PROJECT_STARTERS, starterById } from './project-starters';
import type { SiteTemplate } from './templates';
import { EXAMPLE_SITE } from './templates';
import type { RecentItemsState } from './useRecentItems';
import {
  AngularIcon,
  ClockIcon,
  CloseSmallIcon,
  CubeSmallIcon,
  ExternalIcon,
  FilePlusIcon,
  FolderOpenIcon,
  GlobeIcon,
  GridIcon,
  ListIcon,
  NextIcon,
  PinIcon,
  PlayIcon,
  ReactIcon,
  RefreshIcon,
  SearchIcon,
  SvelteIcon,
  VanillaIcon,
  VueIcon,
  WebsiteIcon,
} from './home-icons';

export interface HomeScreenProps {
  isDesktop: boolean;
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
  onCreateTemplate: (template: SiteTemplate, format?: ExportFormatId) => Promise<boolean>;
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

function examplePreviewDocument(template: SiteTemplate): string {
  const style = `<style>${template.css}</style>`;
  if (/<\/head>/i.test(template.html)) {
    return template.html.replace(/<\/head>/i, `${style}</head>`);
  }
  return `<!DOCTYPE html><html><head>${style}</head><body>${template.html}</body></html>`;
}

export function HomeScreen(props: HomeScreenProps) {
  const { recent } = props;

  const [pane, setPane] = useState<PaneId>('website');
  const [url, setUrl] = useState(readLastClone);
  const [cloning, setCloning] = useState(false);
  const [progress, setProgress] = useState('');
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [cloneNotice, setCloneNotice] = useState<string | null>(null);
  const [busyStarter, setBusyStarter] = useState<StarterId | null>(null);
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
  const mainScroll = useRef<HTMLDivElement>(null);

  const previewDoc = useMemo(() => examplePreviewDocument(EXAMPLE_SITE), []);
  const starter = starterById(pane);

  useEffect(() => {
    mainScroll.current?.scrollTo({ top: 0 });
  }, [pane]);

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

  const createStarter = async (entry: ProjectStarter) => {
    if (busyStarter) return;
    setBusyStarter(entry.id);
    try {
      await props.onCreateTemplate(EXAMPLE_SITE, entry.format);
    } finally {
      setBusyStarter(null);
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

  const navClass = (id: PaneId) => `home-nav-item ${pane === id ? 'is-active' : ''}`;

  return (
    <div className="home-screen">
      <div className="home-pm">
        <header className="home-pm-head">
          <h1>Projects</h1>
        </header>

        <aside className="home-pm-nav" aria-label="Project manager options">
          <div className="home-pm-nav-scroll">
            <section className="home-nav-group">
              <h2 className="home-nav-title">New project</h2>
              {PROJECT_STARTERS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={navClass(entry.id)}
                  aria-current={pane === entry.id ? 'true' : undefined}
                  onClick={() => setPane(entry.id)}
                >
                  <span className="home-nav-icon" aria-hidden>
                    <StarterIcon id={entry.id} />
                  </span>
                  <span className="home-nav-copy">
                    <strong>{entry.label}</strong>
                    <small>{entry.sub}</small>
                  </span>
                </button>
              ))}
            </section>

            <section className="home-nav-group">
              <h2 className="home-nav-title">Open</h2>
              {props.hasProject && (
                <button
                  type="button"
                  className={navClass('resume')}
                  aria-current={pane === 'resume' ? 'true' : undefined}
                  onClick={() => setPane('resume')}
                >
                  <span className="home-nav-icon" aria-hidden>
                    <PlayIcon />
                  </span>
                  <span className="home-nav-copy">
                    <strong>Resume project</strong>
                    <small>{props.projectName}</small>
                  </span>
                </button>
              )}

              <button
                type="button"
                className={navClass('recent')}
                aria-current={pane === 'recent' ? 'true' : undefined}
                onClick={() => setPane('recent')}
              >
                <span className="home-nav-icon" aria-hidden>
                  <ClockIcon />
                </span>
                <span className="home-nav-copy">
                  <strong>Recent work</strong>
                </span>
                <span className="cb-badge">{recent.items.length}</span>
              </button>

              <button
                type="button"
                className={navClass('folder')}
                aria-current={pane === 'folder' ? 'true' : undefined}
                onClick={() => setPane('folder')}
              >
                <span className="home-nav-icon" aria-hidden>
                  <FolderOpenIcon />
                </span>
                <span className="home-nav-copy">
                  <strong>Open folder</strong>
                  <small>Browse a folder on disk</small>
                </span>
              </button>

              <button
                type="button"
                className={navClass('import')}
                aria-current={pane === 'import' ? 'true' : undefined}
                onClick={() => setPane('import')}
              >
                <span className="home-nav-icon" aria-hidden>
                  <FilePlusIcon />
                </span>
                <span className="home-nav-copy">
                  <strong>Import HTML page</strong>
                  <small>One HTML file</small>
                </span>
              </button>

              <button
                type="button"
                className={navClass('project')}
                aria-current={pane === 'project' ? 'true' : undefined}
                onClick={() => setPane('project')}
              >
                <span className="home-nav-icon" aria-hidden>
                  <CubeSmallIcon size={16} />
                </span>
                <span className="home-nav-copy">
                  <strong>Open Cubolt project</strong>
                  <small>Saved project file</small>
                </span>
              </button>
            </section>

            <section className="home-nav-group">
              <h2 className="home-nav-title">Capture</h2>
              <button
                type="button"
                className={navClass('capture')}
                aria-current={pane === 'capture' ? 'true' : undefined}
                onClick={() => setPane('capture')}
              >
                <span className="home-nav-icon" aria-hidden>
                  <GlobeIcon size={16} />
                </span>
                <span className="home-nav-copy">
                  <strong>Capture website</strong>
                  <small>From a public URL</small>
                </span>
              </button>
            </section>
          </div>
        </aside>

        <main className="home-pm-main" aria-label="Project manager content">
          <div className="home-pm-main-scroll" ref={mainScroll}>
            {!props.isDesktop && (
              <div className="cb-note home-browser-note">
                <GlobeIcon />
                <span>
                  The browser preview can edit documents. Recent work, folders and website capture
                  need the desktop app.
                </span>
              </div>
            )}

            {starter && (
              <StarterPane
                starter={starter}
                previewDoc={previewDoc}
                busy={busyStarter === starter.id}
                onCreate={() => void createStarter(starter)}
              />
            )}

            {pane === 'recent' && (
              <section className="home-pane home-pane--recent" aria-labelledby="home-recent-title">
                <header className="home-recent-head">
                  <div className="home-recent-title">
                    <h2 id="home-recent-title">Recent work</h2>
                    <span className="cb-badge">{recent.items.length}</span>
                  </div>

                  <div className="home-recent-tools">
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
                        type="button"
                        className={`cb-iconbtn cb-iconbtn--sm ${layout === 'grid' ? 'is-on' : ''}`}
                        onClick={() => setLayout('grid')}
                        title="Grid"
                        aria-label="Grid layout"
                        aria-pressed={layout === 'grid'}
                      >
                        <GridIcon />
                      </button>
                      <button
                        type="button"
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
                      type="button"
                      className="cb-iconbtn cb-iconbtn--sm"
                      onClick={() => void recent.refresh()}
                      title="Refresh recents"
                      aria-label="Refresh recents"
                      disabled={recent.loading}
                    >
                      <RefreshIcon />
                    </button>
                  </div>
                </header>

                <div className="cb-inline home-filters">
                  <div className="cb-inline" role="group" aria-label="Filter recent work by type">
                    {FILTERS.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        className="cb-chip"
                        aria-pressed={filter === entry.id}
                        onClick={() => setFilter(entry.id)}
                      >
                        {entry.label} {counts[entry.id]}
                      </button>
                    ))}
                  </div>

                  {recent.items.length > 0 && (
                    <button
                      type="button"
                      className="cb-btn cb-btn--ghost cb-btn--sm cb-push"
                      onClick={() => void recent.clear()}
                    >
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
                          className={`home-recent-card kind-${item.kind} ${pinned ? 'is-pinned' : ''} ${
                            item.exists ? '' : 'is-missing'
                          }`}
                          title={`${item.id} - ${KIND_LABEL[item.kind]} - ${relativeTime(item.mtimeMs)}`}
                        >
                          <button
                            type="button"
                            className="home-recent-hit"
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
                          <button
                            type="button"
                            className="cb-btn cb-btn--primary"
                            onClick={props.onNewProject}
                          >
                            Create a project
                          </button>
                          <button
                            type="button"
                            className="cb-btn"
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
                          type="button"
                          className="cb-btn"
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
            )}

            {pane === 'capture' && (
              <section className="home-pane home-pane--capture" aria-label="Capture website">
                <header className="home-pane-head">
                  <span className="cb-badge home-kind">Capture</span>
                  <h2>Capture website</h2>
                  <p>Load a public URL as an editable page.</p>
                </header>

                <div className="home-capture">
                  <form
                    ref={cloneCard}
                    className={`home-capture-bar ${cloning ? 'is-busy' : ''}`}
                    onSubmit={(event) => {
                      event.preventDefault();
                      void startClone(url);
                    }}
                  >
                    <div className="cb-field cb-field--lg cb-grow">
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
                        placeholder="Paste a public URL"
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
                      className="cb-btn cb-btn--primary cb-btn--lg home-capture-submit"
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

                  <div className="cb-inline home-capture-options">
                    <label className="cb-check">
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
                    className={`home-clone-note cb-hint ${cloneError ? 'is-error' : ''}`}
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
            )}

            {pane === 'resume' && (
              <ActionPane
                kind="Project"
                title="Resume project"
                description={`Continue editing ${props.projectName}.`}
                hint={props.projectDirty ? 'Unsaved changes are waiting.' : undefined}
                actionLabel="Resume project"
                onAction={props.onResumeProject}
              />
            )}

            {pane === 'folder' && (
              <ActionPane
                kind="Workspace"
                title="Open folder"
                description="Edit the HTML, CSS and JavaScript files in a folder on your computer."
                hint={props.folderName ? `Current folder: ${props.folderName}` : undefined}
                actionLabel="Choose folder"
                shortcut="Ctrl+Shift+O"
                disabled={!props.isDesktop}
                onAction={props.onOpenFolder}
              />
            )}

            {pane === 'import' && (
              <ActionPane
                kind="Import"
                title="Import HTML page"
                description="Load one HTML page and its linked local stylesheets into a new project."
                actionLabel="Choose HTML file"
                disabled={!props.isDesktop}
                onAction={props.onImportHtml}
              />
            )}

            {pane === 'project' && (
              <ActionPane
                kind="Project"
                title="Open Cubolt project"
                description="Open a saved .cubolt project file."
                actionLabel="Choose .cubolt file"
                shortcut="Ctrl+O"
                disabled={!props.isDesktop}
                onAction={props.onOpenProject}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function StarterIcon({ id }: { id: StarterId }) {
  if (id === 'website') return <WebsiteIcon />;
  if (id === 'vanilla') return <VanillaIcon />;
  if (id === 'react') return <ReactIcon />;
  if (id === 'vue') return <VueIcon />;
  if (id === 'nextjs') return <NextIcon />;
  if (id === 'svelte') return <SvelteIcon />;
  return <AngularIcon />;
}

function StarterPane({
  starter,
  previewDoc,
  busy,
  onCreate,
}: {
  starter: ProjectStarter;
  previewDoc: string;
  busy: boolean;
  onCreate: () => void;
}) {
  return (
    <section className="home-pane home-pane--starter" aria-label={starter.title}>
      <header className="home-pane-head">
        <span className="cb-badge home-kind">{starter.kind}</span>
        <h2>{starter.title}</h2>
        <p>{starter.description}</p>
      </header>

      <div className="home-preview">
        <div className="home-preview-bar">
          <span>{EXAMPLE_SITE.name}</span>
          <span className="cb-hint">Preview</span>
        </div>
        <iframe
          className="home-preview-frame"
          title={`${EXAMPLE_SITE.name} preview`}
          srcDoc={previewDoc}
          sandbox=""
          tabIndex={-1}
        />
      </div>

      <section className="home-output" aria-label="Project files">
        <div className="home-output-head">
          <h3>{starter.kind === 'Framework' ? 'Project files' : 'Export files'}</h3>
          <span className="cb-hint">
            {starter.files.length} {starter.files.length === 1 ? 'file' : 'files'}
          </span>
        </div>
        <ul className="home-output-files">
          {starter.files.map((file) => (
            <li key={file}>
              <code>{file}</code>
            </li>
          ))}
        </ul>
        <p className="cb-hint">{starter.hint}</p>
      </section>

      <div className="home-pane-actions">
        <button
          type="button"
          className="cb-btn cb-btn--primary cb-btn--lg"
          onClick={onCreate}
          disabled={busy}
        >
          {busy ? (
            <>
              <span className="home-spinner" />
              Creating
            </>
          ) : (
            'Create project'
          )}
        </button>
      </div>
    </section>
  );
}

function ActionPane({
  kind,
  title,
  description,
  hint,
  actionLabel,
  shortcut,
  disabled = false,
  onAction,
}: {
  kind: string;
  title: string;
  description: string;
  hint?: string;
  actionLabel: string;
  shortcut?: string;
  disabled?: boolean;
  onAction: () => void;
}) {
  return (
    <section className="home-pane home-pane--action" aria-label={title}>
      <header className="home-pane-head">
        <span className="cb-badge home-kind">{kind}</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </header>

      <div className="home-action-card">
        <div className="home-action-meta">
          {hint && <span>{hint}</span>}
          {shortcut && (
            <span className="home-action-shortcut">
              <kbd className="cb-kbd">Ctrl</kbd>
              {shortcut.split('+').slice(1).map((key) => (
                <kbd className="cb-kbd" key={key}>
                  {key}
                </kbd>
              ))}
            </span>
          )}
        </div>
        <button
          type="button"
          className="cb-btn cb-btn--primary cb-btn--lg"
          onClick={onAction}
          disabled={disabled}
        >
          {actionLabel}
        </button>
      </div>
    </section>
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

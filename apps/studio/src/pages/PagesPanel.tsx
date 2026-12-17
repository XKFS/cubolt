import { useEffect, useMemo, useState } from 'react';
import type { Editor } from 'grapesjs';
import {
  addPage,
  canonicalPath,
  clearComponentLink,
  collectPageLinks,
  countLinks,
  duplicatePage,
  getSelectedPageId,
  normalizePagePath,
  readComponentLink,
  readPageEntries,
  removePage,
  resolveLinkTarget,
  selectPage,
  setComponentExternalLink,
  setComponentPageLink,
  setPageMeta,
  stampLinksToPage,
} from './page-model';
import type { PageEntry, PageLink } from './page-model';

interface Props {
  editor: Editor | null;
  visible: boolean;
  onNotify: (message: string) => void;
  /** Desktop-only import actions. Missing in the browser fallback. */
  importActions?: {
    addFromFile: () => Promise<number | null>;
    importFolder: () => Promise<number | null>;
    addFromUrl: (url: string, onProgress?: (message: string) => void) => Promise<number | null>;
  };
}

interface EditState {
  id: string;
  name: string;
  path: string;
  title: string;
}

const EVENT_REFRESH =
  /^(page$|page:|component:(selected|deselected|add|remove|update)|styleable:|css:|undo|redo)/;

/**
 * Page list, page actions and the link inspector.
 *
 * This is a normal React panel over the GrapesJS Pages API. Page metadata lives
 * on the page model (`cubolt`), so saving the project saves the page list too.
 */
export function PagesPanel({ editor, visible, onNotify, importActions }: Props) {
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<EditState | null>(null);
  const [error, setError] = useState('');
  const [externalDraft, setExternalDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!editor) return;
    let frame = 0;

    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setVersion((value) => value + 1);
      });
    };

    const onEvent = (event: string) => {
      if (EVENT_REFRESH.test(event)) schedule();
    };

    editor.on('all', onEvent);
    return () => {
      editor.off('all', onEvent);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [editor]);

  const pages = useMemo(() => readPageEntries(editor), [editor, version]);
  const links = useMemo(() => collectPageLinks(editor), [editor, version]);
  const counts = useMemo(() => countLinks(links, pages), [links, pages]);

  const selectedPageId = getSelectedPageId(editor);
  const selectedPage = pages.find((page) => page.id === selectedPageId) ?? pages[0];
  const selectedComponent = editor?.getSelected?.() ?? null;
  const selectedLink = readComponentLink(selectedComponent);
  const selectedTarget =
    selectedLink && selectedPage
      ? resolveLinkTarget(
          editor,
          selectedLink.href,
          selectedPage.path,
          selectedLink.pageId,
        )
      : undefined;

  const pageLinks = links.filter((link) => link.pageId === selectedPage?.id);
  const incoming = links.filter(
    (link) => link.targetPageId === selectedPage?.id && link.pageId !== selectedPage?.id,
  );

  useEffect(() => {
    setExternalDraft(
      selectedLink && !selectedLink.pageId && selectedLink.href
        ? selectedLink.href
        : '',
    );
  }, [selectedLink?.componentId, selectedLink?.href]);

  if (!editor) {
    return <div className="pages-empty">The editor is starting…</div>;
  }

  const refresh = () => setVersion((value) => value + 1);

  const beginEdit = (page: PageEntry) => {
    setError('');
    setEditing({ id: page.id, name: page.name, path: page.path, title: page.title });
  };

  const commitEdit = () => {
    if (!editing) return;
    const page = pages.find((entry) => entry.id === editing.id);
    if (!page) {
      setEditing(null);
      return;
    }

    let nextPath = page.path;
    try {
      nextPath = normalizePagePath(editing.path);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return;
    }

    const clash = pages.some(
      (entry) =>
        entry.id !== page.id &&
        canonicalPath(entry.path) === canonicalPath(nextPath),
    );
    if (clash) {
      setError(`Another page already uses ${nextPath}.`);
      return;
    }

    if (nextPath !== page.path) {
      // Links that worked before the move keep working after it.
      stampLinksToPage(editor, page.id);
    }

    setPageMeta(editor, page.id, {
      name: editing.name,
      path: nextPath,
      title: editing.title,
    });
    setEditing(null);
    setError('');
    refresh();
    onNotify(`Updated ${editing.name || page.name}`);
  };

  const createPage = () => {
    const created = addPage(editor, { select: true });
    if (!created) return;
    refresh();
    onNotify(`Added ${created.name}`);
    beginEdit(created);
  };

  const runImport = async (label: string, action: () => Promise<number | null>) => {
    if (busy) return;
    setBusy(true);
    setStatus(label);
    setError('');
    try {
      const count = await action();
      if (count) {
        refresh();
        setStatus(`Added ${count} page${count === 1 ? '' : 's'}.`);
      } else {
        setStatus('');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus('');
    } finally {
      setBusy(false);
    }
  };

  const importFile = () => {
    if (!importActions) return;
    void runImport('Reading the HTML file…', importActions.addFromFile);
  };

  const importFolder = () => {
    if (!importActions) return;
    void runImport('Reading the folder (up to 50 pages)…', importActions.importFolder);
  };

  const importUrl = () => {
    if (!importActions) return;
    const url = urlDraft.trim();
    if (!/^https?:\/\//i.test(url)) {
      setError('Enter a full URL, starting with http:// or https://.');
      return;
    }
    void runImport('Capturing the page…', () => importActions.addFromUrl(url));
  };

  const copyPage = (page: PageEntry) => {
    const created = duplicatePage(editor, page.id);
    if (!created) return;
    refresh();
    onNotify(`Duplicated ${page.name}`);
  };

  const deletePage = (page: PageEntry) => {
    if (pages.length <= 1) {
      onNotify('Keep at least one page.');
      return;
    }

    const incomingCount = links.filter((link) => link.targetPageId === page.id).length;
    const isHome = page.path === '/';
    const nextHome = pages.find((entry) => entry.id !== page.id);
    const consequences = isHome
      ? `“${nextHome?.name ?? 'The next page'}” becomes the new home page at /.`
      : incomingCount
        ? `${incomingCount} link${incomingCount === 1 ? '' : 's'} to it will be removed.`
        : 'Nothing links here.';
    if (!window.confirm(`Remove “${page.name}”?\n\n${consequences}`)) return;

    if (removePage(editor, page.id)) {
      refresh();
      onNotify(`Removed ${page.name}`);
    }
  };

  const linkToPage = (page: PageEntry) => {
    if (!selectedLink) return;
    setComponentPageLink(selectedLink.component, page);
    refresh();
    onNotify(`Linked to ${page.name} (${page.path})`);
  };

  const linkToNewPage = () => {
    if (!selectedLink) return;
    const created = addPage(editor, { select: false });
    if (!created) return;
    setComponentPageLink(selectedLink.component, created);
    refresh();
    onNotify(`Added ${created.name} and linked to it`);
    beginEdit(created);
  };

  const linkExternal = () => {
    if (!selectedLink || !externalDraft.trim()) return;
    const value = externalDraft.trim();
    if (!/^(https?:\/\/|mailto:|tel:|#|\/)/i.test(value)) {
      setError('Use a full URL, mailto:, tel:, a #fragment or a /path.');
      return;
    }
    setComponentExternalLink(selectedLink.component, value);
    setError('');
    refresh();
    onNotify(`Linked to ${value}`);
  };

  const unlink = () => {
    if (!selectedLink) return;
    clearComponentLink(selectedLink.component);
    setExternalDraft('');
    refresh();
    onNotify('Removed the link');
  };

  const openLink = () => {
    if (!selectedLink) return;
    if (selectedTarget) {
      selectPage(editor, selectedTarget.id);
      refresh();
      return;
    }
    if (selectedLink.href && !selectedLink.href.startsWith('#')) {
      window.open(selectedLink.href, '_blank', 'noopener');
    }
  };

  const jumpToLink = (link: PageLink) => {
    selectPage(editor, link.pageId);
    const component = (editor as any).Components?.getById?.(link.componentId);
    if (component) (editor as any).select?.(component);
    refresh();
  };

  const description = (link: PageLink): string => {
    if (link.targetPageId) {
      const target = pages.find((page) => page.id === link.targetPageId);
      return target ? `${target.name} · ${target.path}` : 'Missing page';
    }
    if (!link.href) return 'No destination';
    if (link.href.startsWith('#')) return `Anchor ${link.href}`;
    if (/^https?:\/\//i.test(link.href)) return link.href;
    if (/^(mailto:|tel:)/i.test(link.href)) return link.href;
    return `${link.href} · not a page yet`;
  };

  return (
    <div className={`pages-panel ${visible ? '' : 'is-hidden'}`}>
      <div className="pages-head">
        <span className="pages-title">Pages</span>
        <span className="pages-count">
          {pages.length} page{pages.length === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          className="icon-button"
          title="Add a page"
          aria-label="Add a page"
          onClick={createPage}
        >
          +
        </button>
      </div>

      <div className="pages-scroll">
        <ul className="pages-list">
          {pages.map((page) => {
            const count = counts.get(page.id) ?? { outgoing: 0, incoming: 0 };
            const active = page.id === selectedPage?.id;
            const isEditing = editing?.id === page.id;

            return (
              <li key={page.id} className={`page-row ${active ? 'is-active' : ''}`}>
                {isEditing ? (
                  <div className="page-edit">
                    <label>
                      <span>Name</span>
                      <input
                        value={editing.name}
                        onChange={(event) =>
                          setEditing({ ...editing, name: event.target.value })
                        }
                        autoFocus
                      />
                    </label>
                    <label>
                      <span>Title</span>
                      <input
                        value={editing.title}
                        onChange={(event) =>
                          setEditing({ ...editing, title: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      <span>Path</span>
                      <input
                        value={editing.path}
                        onChange={(event) =>
                          setEditing({ ...editing, path: event.target.value })
                        }
                        placeholder="/about/"
                        spellCheck={false}
                        disabled={page.path === '/'}
                        title={
                          page.path === '/'
                            ? 'The home page always lives at /. Remove it to promote another page.'
                            : undefined
                        }
                      />
                    </label>
                    <div className="page-edit-actions">
                      <button type="button" className="primary" onClick={commitEdit}>
                        Save
                      </button>
                      <button type="button" className="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="page-main"
                      onClick={() => {
                        selectPage(editor, page.id);
                        refresh();
                      }}
                    >
                      <span className="page-name">
                        {page.name}
                        {page.path === '/' && <span className="page-badge">Home</span>}
                      </span>
                      <span className="page-path">{page.path}</span>
                    </button>
                    <span
                      className="page-counts"
                      title={`${count.outgoing} outgoing, ${count.incoming} incoming`}
                    >
                      {count.outgoing > 0 && <span>→{count.outgoing}</span>}
                      {count.incoming > 0 && <span>←{count.incoming}</span>}
                    </span>
                    <div className="page-actions">
                      <button
                        type="button"
                        className="icon-button"
                        title="Rename or change path"
                        aria-label="Edit page"
                        onClick={() => beginEdit(page)}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title="Duplicate page"
                        aria-label="Duplicate page"
                        onClick={() => copyPage(page)}
                      >
                        ⧉
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title="Remove page"
                        aria-label="Remove page"
                        onClick={() => deletePage(page)}
                        disabled={pages.length <= 1}
                      >
                        ✕
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>

        {error && <p className="page-error">{error}</p>}

        {importActions && (
          <section className="pages-section">
            <h3>Add pages</h3>
            <div className="page-import-actions">
              <button
                type="button"
                className="ghost"
                onClick={importFile}
                disabled={busy}
                title="Read one HTML file and its local stylesheets"
              >
                HTML file
              </button>
              <button
                type="button"
                className="ghost"
                onClick={importFolder}
                disabled={busy}
                title="Read every HTML file in a folder (max 50)"
              >
                Folder
              </button>
            </div>
            <label className="link-field">
              <span>From a live URL</span>
              <input
                value={urlDraft}
                onChange={(event) => setUrlDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') importUrl();
                }}
                placeholder="https://example.com/about"
                spellCheck={false}
                disabled={busy}
              />
            </label>
            <div className="page-import-actions">
              <button type="button" className="ghost" onClick={importUrl} disabled={busy}>
                Capture page
              </button>
            </div>
            {status && <p className="pages-hint">{status}</p>}
          </section>
        )}

        <section className="pages-section">
          <h3>Selected link</h3>
          {selectedLink ? (
            <div className="link-inspector">
              <p className="link-summary">
                {selectedLink.tag === 'button' ? 'Button' : 'Link'}:{' '}
                <strong>{selectedLink.text || '(no text)'}</strong>
                <span>{selectedLink.href || 'no destination'}</span>
              </p>

              <label className="link-field">
                <span>Go to page</span>
                <select
                  value={selectedTarget?.id ?? ''}
                  onChange={(event) => {
                    const target = pages.find((page) => page.id === event.target.value);
                    if (target) linkToPage(target);
                  }}
                >
                  <option value="">Choose a page…</option>
                  {pages.map((page) => (
                    <option key={page.id} value={page.id} disabled={page.id === selectedPage?.id}>
                      {page.name} · {page.path}
                    </option>
                  ))}
                </select>
              </label>

              <label className="link-field">
                <span>External URL or #anchor</span>
                <input
                  value={externalDraft}
                  onChange={(event) => setExternalDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') linkExternal();
                  }}
                  placeholder="https://example.com or #pricing"
                  spellCheck={false}
                />
              </label>

              <div className="link-actions">
                <button type="button" className="ghost" onClick={linkExternal}>
                  Use URL
                </button>
                <button type="button" className="ghost" onClick={linkToNewPage}>
                  New page + link
                </button>
                <button type="button" className="ghost" onClick={openLink}>
                  Open
                </button>
                <button type="button" className="ghost danger" onClick={unlink}>
                  Unlink
                </button>
              </div>
            </div>
          ) : (
            <p className="pages-hint">
              Select a link or button on the canvas to see where it goes and change its target.
            </p>
          )}
        </section>

        <section className="pages-section">
          <h3>
            Links on {selectedPage?.name ?? 'this page'}
            <span className="pages-muted">{pageLinks.length}</span>
          </h3>
          {pageLinks.length ? (
            <ul className="link-list">
              {pageLinks.map((link) => (
                <li key={`${link.pageId}-${link.componentId}-${link.href}`}>
                  <button type="button" onClick={() => jumpToLink(link)}>
                    <span className="link-text">{link.text || '(no text)'}</span>
                    <span className={`link-target ${link.targetPageId ? 'is-page' : ''}`}>
                      {description(link)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pages-hint">No links on this page yet.</p>
          )}
        </section>

        <section className="pages-section">
          <h3>
            Linked from other pages
            <span className="pages-muted">{incoming.length}</span>
          </h3>
          {incoming.length ? (
            <ul className="link-list">
              {incoming.map((link) => {
                const source = pages.find((page) => page.id === link.pageId);
                return (
                  <li key={`${link.pageId}-${link.componentId}-${link.href}`}>
                    <button type="button" onClick={() => jumpToLink(link)}>
                      <span className="link-text">{link.text || '(no text)'}</span>
                      <span className="link-target is-page">
                        from {source?.name ?? 'another page'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="pages-hint">No other page links here yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * Multi-page model.
 *
 * GrapesJS already stores one component tree per page and shares the CSS
 * composer between them, which is exactly how a small static site behaves. What
 * it does not have is a URL for each page, so this module adds a small
 * `cubolt` record to every page:
 *
 *   { name, path, title, source? }
 *
 * The record is saved with the project (`getProjectData`) and exported as
 * clean HTML later. Paths are always root-absolute and end in `/` unless they
 * name an `.html` file, mirroring how static hosts resolve them:
 *
 *   /            -> index.html
 *   /about/      -> about/index.html
 *   /blog/post/  -> blog/post/index.html
 *   /about.html  -> about.html
 *
 * Nothing here touches disk or the network. It is pure model + string logic so
 * it can be tested without a browser.
 */

import type { GjsComponent } from '@cubolt/engine';

/**
 * The GrapesJS editor surface this module uses. Kept loose so both the engine's
 * narrow `GjsEditor` and GrapesJS' full `Editor` fit without casts.
 */
export type EditorLike = any;

export interface PageSourceMeta {
  headHtml: string;
  baseHref: string;
  language: string;
  finalUrl: string;
}

export interface PageMeta {
  name: string;
  path: string;
  title: string;
  source?: PageSourceMeta;
}

/** The slice of the GrapesJS Page model this module relies on. */
export interface GjsPage {
  getId(): string;
  getName?(): string;
  getMainComponent?(): GjsComponent | undefined;
  get(key: string): any;
  set(key: string, value?: any, opts?: any): any;
}

export interface PageEntry extends PageMeta {
  id: string;
  page: GjsPage;
  root?: GjsComponent;
}

export interface PageLink {
  /** Page that owns the anchor. */
  pageId: string;
  componentId: string;
  href: string;
  text: string;
  /** Resolved Cubolt page id, when the link points at another page. */
  targetPageId?: string;
  external: boolean;
}

const EXTERNAL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/* ------------------------------------------------------------------ */
/* Paths                                                               */
/* ------------------------------------------------------------------ */

/** Normalize any user- or import-provided page path. */
export function normalizePagePath(value: string): string {
  const raw = (value || '').trim().replace(/\\/g, '/');
  if (!raw) return '/';

  const withoutSuffix = raw.split(/[?#]/, 1)[0] || '/';
  const parts = withoutSuffix.split('/').filter((part) => part && part !== '.');
  if (parts.some((part) => part === '..')) {
    throw new Error('Page paths cannot contain "..".');
  }

  const joined = `/${parts.join('/')}`.replace(/\/{2,}/g, '/');
  if (joined === '/' || joined.endsWith('/')) return joined;
  return /\.html?$/i.test(joined) ? joined : `${joined}/`;
}

/** File name a page is written to inside an exported bundle. */
export function pageOutputFile(pagePath: string): string {
  const path = normalizePagePath(pagePath);
  if (path === '/') return 'index.html';
  if (/\.html?$/i.test(path)) return path.replace(/^\/+/, '');
  return `${path.replace(/^\/+|\/+$/g, '')}/index.html`;
}

/** URL path served for an output file. */
export function pageUrlPath(pagePath: string): string {
  const path = normalizePagePath(pagePath);
  return path === '/' ? '/' : path;
}

/** Turn a page name into a path-safe slug. */
export function slugifyPageName(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Return `base` or `base-2`, `base-3`, ... until it is unused. */
export function uniquePagePath(base: string, taken: Iterable<string>): string {
  const used = new Set(Array.from(taken, (path) => canonicalPath(path)));
  const candidate = normalizePagePath(base);
  if (!used.has(canonicalPath(candidate))) return candidate;

  let stem = candidate;
  if (/\/index\.html?$/i.test(stem)) {
    stem = stem.slice(0, -'index.html'.length).replace(/\/+$/, '');
  } else {
    stem = stem.replace(/\/+$/, '');
  }
  const suffixBase = stem || '/page';
  let index = 2;
  while (used.has(canonicalPath(`${suffixBase}-${index}/`))) index += 1;
  return normalizePagePath(`${suffixBase}-${index}/`);
}

/**
 * Relative link from one exported page to another.
 *
 *   /            -> /           "./"
 *   /about/      -> /           "../"
 *   /            -> /about/     "about/"
 *   /about/      -> /contact/   "../contact/"
 *   /about.html  -> /           "./"
 */
export function relativePageLink(fromPagePath: string, toPagePath: string): string {
  const fromDir = directoryParts(pageOutputFile(fromPagePath));
  const to = normalizePagePath(toPagePath);

  if (to === '/') {
    return fromDir.length ? '../'.repeat(fromDir.length) : './';
  }

  const toParts = to.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  let common = 0;
  while (
    common < fromDir.length &&
    common < toParts.length &&
    fromDir[common] === toParts[common]
  ) {
    common += 1;
  }

  const up = '../'.repeat(fromDir.length - common);
  const rest = toParts.slice(common);
  const down = to.endsWith('/') ? (rest.length ? `${rest.join('/')}/` : '') : rest.join('/');
  const relative = `${up}${down}`;
  return relative || './';
}

function directoryParts(filePath: string): string[] {
  const parts = filePath.split('/').filter(Boolean);
  parts.pop();
  return parts;
}

/* ------------------------------------------------------------------ */
/* Page records                                                        */
/* ------------------------------------------------------------------ */

export function getAllPages(editor: EditorLike | null | undefined): GjsPage[] {
  const pages = (editor as any)?.Pages;
  const list = pages?.getAll?.();
  return Array.isArray(list) ? (list as GjsPage[]) : [];
}

export function getSelectedPageId(editor: EditorLike | null | undefined): string | undefined {
  return (editor as any)?.Pages?.getSelected?.()?.getId?.();
}

export function readPageMeta(page: GjsPage, index: number): PageMeta {
  const raw = page.get('cubolt');
  const stored = isPageMeta(raw) ? raw : undefined;

  const fallbackName =
    page.getName?.()?.trim() || (index === 0 ? 'Home' : `Page ${index + 1}`);
  const name = stored?.name?.trim() || fallbackName;
  const fallbackPath = index === 0 ? '/' : `/${slugifyPageName(name) || `page-${index + 1}`}/`;

  return {
    name,
    path: safePagePath(stored?.path, fallbackPath),
    title: stored?.title?.trim() || name,
    source: stored?.source,
  };
}

export function readPageEntries(editor: EditorLike | null | undefined): PageEntry[] {
  return getAllPages(editor).map((page, index) => {
    const meta = readPageMeta(page, index);
    return {
      id: page.getId(),
      ...meta,
      page,
      root: page.getMainComponent?.(),
    };
  });
}

/** Give every page a URL once, fixing duplicates without touching content. */
export function ensurePageMeta(editor: EditorLike | null | undefined): void {
  const taken: string[] = [];
  getAllPages(editor).forEach((page, index) => {
    const meta = readPageMeta(page, index);
    const path = uniquePagePath(meta.path, taken);
    taken.push(path);

    const current = page.get('cubolt');
    const next: PageMeta = { ...meta, path };
    if (!page.getName?.()?.trim() && next.name) page.set('name', next.name);
    if (isPageMeta(current) && sameMeta(current, next)) return;
    page.set('cubolt', next);
  });
}

export function setPageMeta(
  editor: EditorLike,
  pageId: string,
  patch: Partial<PageMeta>,
): PageMeta | undefined {
  const pages = getAllPages(editor);
  const page = pages.find((item) => item.getId() === pageId);
  if (!page) return undefined;

  const index = pages.indexOf(page);
  const meta = readPageMeta(page, index);
  const name = patch.name?.trim() || meta.name;
  const next: PageMeta = {
    ...meta,
    ...patch,
    path: patch.path !== undefined ? safePagePath(patch.path, meta.path) : meta.path,
    name,
    title:
      patch.title !== undefined
        ? patch.title.trim() || name
        : meta.title === meta.name
          ? name
          : meta.title,
  };

  if (patch.name !== undefined) page.getName?.() !== next.name && page.set('name', next.name);
  page.set('cubolt', next);
  return next;
}

export interface AddPageOptions {
  name?: string;
  path?: string;
  /** Component JSON or HTML for the new page. */
  content?: unknown;
  html?: string;
  select?: boolean;
}

export function addPage(editor: EditorLike, options: AddPageOptions = {}): PageEntry | undefined {
  const existing = readPageEntries(editor);
  const name = options.name?.trim() || `Page ${existing.length + 1}`;
  const path = uniquePagePath(
    options.path?.trim() || `/${slugifyPageName(name) || `page-${existing.length + 1}`}/`,
    existing.map((entry) => entry.path),
  );

  const props: Record<string, unknown> = {
    name,
    cubolt: { name, path, title: name } satisfies PageMeta,
  };
  if (options.content !== undefined) props.component = options.content;
  else if (options.html) props.component = options.html;

  const page = (editor as any).Pages?.add(props, { select: options.select !== false }) as
    | GjsPage
    | undefined;
  if (!page) return undefined;

  return {
    id: page.getId(),
    name,
    path,
    title: name,
    page,
    root: page.getMainComponent?.(),
  };
}

export function duplicatePage(editor: EditorLike, pageId: string): PageEntry | undefined {
  const entries = readPageEntries(editor);
  const source = entries.find((entry) => entry.id === pageId);
  if (!source) return undefined;

  const name = `${source.name} copy`;
  const content = cloneComponents(source.root);
  return addPage(editor, {
    name,
    path: uniquePagePath(`${source.path === '/' ? '/home' : source.path.replace(/\/+$/, '')}-copy/`, entries.map((entry) => entry.path)),
    content,
    select: true,
  });
}

export function removePage(editor: EditorLike, pageId: string): boolean {
  const manager = (editor as any).Pages;
  const pages = getAllPages(editor);
  if (!manager || pages.length <= 1) return false;

  const entries = readPageEntries(editor);
  const target = entries.find((page) => page.id === pageId);
  if (!target) return false;

  const isHome = target.path === '/';
  const replacement = isHome ? entries.find((page) => page.id !== pageId) : undefined;

  // A deleted page must not leave dead links behind. When the home page goes
  // away, another page takes over `/`, so links that pointed at `/` keep
  // working and only the stable marker has to be dropped.
  clearLinksToPage(editor, pageId, { keepHref: isHome });

  if (replacement) {
    replacement.page.set('cubolt', {
      ...readPageMeta(replacement.page, entries.indexOf(replacement)),
      path: '/',
    } satisfies PageMeta);
  }

  const selected = getSelectedPageId(editor);
  if (selected === pageId) {
    const next = replacement?.page ?? pages.find((page) => page.getId() !== pageId);
    if (next) manager.select?.(next);
  }

  manager.remove?.(target.page);
  return true;
}

/**
 * Unlink every anchor that points at a page. Called before the page is
 * removed so the exported site does not gain 404s.
 */
export function clearLinksToPage(
  editor: EditorLike,
  pageId: string,
  options: { keepHref?: boolean } = {},
): number {
  const entries = readPageEntries(editor);
  const target = entries.find((page) => page.id === pageId);
  if (!target) return 0;

  let cleared = 0;
  for (const entry of entries) {
    if (entry.id === pageId) continue;
    for (const component of walkComponents(entry.root)) {
      const location = readComponentLink(component);
      if (!location) continue;

      const pointsAtPage =
        location.pageId === pageId ||
        (!location.pageId &&
          resolveHrefToPage(location.href, entry.path, entries)?.id === pageId);
      if (!pointsAtPage) continue;

      const attrs = readAttributes(component);
      delete attrs['data-cubolt-page'];
      if (!options.keepHref) delete attrs.href;
      component.setAttributes?.(attrs);
      cleared += 1;
    }
  }

  return cleared;
}

export function selectPage(editor: EditorLike, pageId: string): void {
  (editor as any).Pages?.select?.(pageId);
}

/**
 * Collapse the project to a single page. Used when an HTML file, a cloned site
 * or a template replaces the document: it is a new unsaved site, not an extra
 * page on the previous one.
 */
export function resetToSinglePage(
  editor: EditorLike,
  name?: string,
  source?: PageSourceMeta,
): void {
  const manager = (editor as any).Pages;
  const pages = getAllPages(editor);
  const first = pages[0];

  for (const page of pages.slice(1)) manager?.remove?.(page);
  if (!first) return;

  manager?.select?.(first);
  const metaName = name?.trim() || 'Home';
  first.set('name', metaName);
  first.set('cubolt', {
    name: metaName,
    path: '/',
    title: metaName,
    ...(source ? { source } : {}),
  } satisfies PageMeta);
}

/** Copy the legacy envelope-level capture metadata onto a page once. */
export function attachPageSource(
  editor: EditorLike,
  pageId: string,
  source: PageSourceMeta,
): void {
  const page = getAllPages(editor).find((item) => item.getId() === pageId);
  if (!page) return;
  const index = getAllPages(editor).indexOf(page);
  const meta = readPageMeta(page, index);
  if (meta.source) return;
  page.set('cubolt', { ...meta, source });
}

/* ------------------------------------------------------------------ */
/* Links                                                               */
/* ------------------------------------------------------------------ */

export interface LinkLocation {
  component: any;
  componentId: string;
  href: string;
  pageId?: string;
  text: string;
  tag: string;
}

/** Read the anchor-like information from the selected component. */
export function readComponentLink(component: any): LinkLocation | null {
  if (!component) return null;

  const tag = String(component.get('tagName') || component.get('type') || '').toLowerCase();
  const attrs = readAttributes(component);
  const href = typeof attrs.href === 'string' ? attrs.href : '';
  const isAnchor = tag === 'a' || Boolean(href);
  const isButton = tag === 'button';
  if (!isAnchor && !isButton) return null;

  return {
    component,
    componentId: component.getId?.() ?? '',
    href,
    pageId:
      typeof attrs['data-cubolt-page'] === 'string'
        ? attrs['data-cubolt-page']
        : undefined,
    text: componentText(component),
    tag,
  };
}

/** Every link on every page, with its resolved target. */
export function collectPageLinks(editor: EditorLike | null | undefined): PageLink[] {
  const entries = readPageEntries(editor);
  const links: PageLink[] = [];

  for (const entry of entries) {
    for (const component of walkComponents(entry.root)) {
      const location = readComponentLink(component);
      if (!location) continue;

      const targetPageId =
        (location.pageId && entries.some((item) => item.id === location.pageId)
          ? location.pageId
          : undefined) ??
        resolveHrefToPage(location.href, entry.path, entries)?.id;

      links.push({
        pageId: entry.id,
        componentId: component.getId?.() ?? '',
        href: location.href,
        text: location.text,
        targetPageId,
        external: !targetPageId && isExternalHref(location.href),
      });
    }
  }

  return links;
}

export interface LinkCounts {
  outgoing: number;
  incoming: number;
}

export function countLinks(links: PageLink[], pages: PageEntry[]): Map<string, LinkCounts> {
  const counts = new Map<string, LinkCounts>();
  for (const page of pages) counts.set(page.id, { outgoing: 0, incoming: 0 });

  for (const link of links) {
    if (!link.targetPageId) continue;
    const from = counts.get(link.pageId);
    if (from) from.outgoing += 1;
    const to = counts.get(link.targetPageId);
    if (to) to.incoming += 1;
  }

  return counts;
}

/** Resolve a raw href to a page id, honouring a marker first. */
export function resolveLinkTarget(
  editor: EditorLike | null | undefined,
  href: string,
  fromPagePath: string,
  marker?: string,
): PageEntry | undefined {
  const entries = readPageEntries(editor);
  if (marker) {
    const marked = entries.find((entry) => entry.id === marker);
    if (marked) return marked;
  }
  return resolveHrefToPage(href, fromPagePath, entries);
}

export function resolveHrefToPage(
  href: string,
  fromPagePath: string,
  entries: PageEntry[],
): PageEntry | undefined {
  const path = internalHrefPath(href, fromPagePath);
  if (path === null) return undefined;

  const target = canonicalPath(path);
  return entries.find((entry) => {
    if (canonicalPath(entry.path) === target) return true;
    return canonicalPath(`/${pageOutputFile(entry.path)}`) === target;
  });
}

/** Point an anchor (or button) at a page, or turn the button into a link. */
export function setComponentPageLink(component: any, page: PageEntry): void {
  if (!component) return;
  if (String(component.get('tagName') || '').toLowerCase() === 'button') {
    component.set('tagName', 'a');
    component.set('void', false);
  }

  const attrs = readAttributes(component);
  attrs.href = page.path;
  attrs['data-cubolt-page'] = page.id;
  component.setAttributes?.(attrs);
}

export function setComponentExternalLink(component: any, href: string): void {
  if (!component) return;
  if (String(component.get('tagName') || '').toLowerCase() === 'button') {
    component.set('tagName', 'a');
    component.set('void', false);
  }

  const attrs = readAttributes(component);
  attrs.href = href;
  delete attrs['data-cubolt-page'];
  component.setAttributes?.(attrs);
}

export function clearComponentLink(component: any): void {
  if (!component) return;
  const attrs = readAttributes(component);
  delete attrs.href;
  delete attrs['data-cubolt-page'];
  component.setAttributes?.(attrs);
}

/**
 * When a path changes, keep existing links working by stamping the stable page
 * marker on every anchor that resolved to this page before the edit.
 */
export function stampLinksToPage(editor: EditorLike, pageId: string): void {
  const entries = readPageEntries(editor);
  const page = entries.find((entry) => entry.id === pageId);
  if (!page) return;

  for (const entry of entries) {
    for (const component of walkComponents(entry.root)) {
      const location = readComponentLink(component);
      if (!location || location.pageId) continue;
      if (resolveHrefToPage(location.href, entry.path, entries)?.id !== pageId) continue;

      const attrs = readAttributes(component);
      attrs['data-cubolt-page'] = pageId;
      component.setAttributes?.(attrs);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function isExternalHref(href: string): boolean {
  const value = (href || '').trim();
  if (!value || value.startsWith('#')) return false;
  return internalHrefPath(value, '/') === null;
}

/**
 * Root-absolute path an href points at, or `null` when it leaves the site.
 * Query strings and fragments are ignored for matching.
 */
export function internalHrefPath(href: string, fromPagePath: string): string | null {
  const value = (href || '').trim();
  if (!value || value.startsWith('#')) return null;
  if (value.startsWith('//')) return null;
  if (EXTERNAL_SCHEME.test(value)) return null;

  const clean = value.split(/[?#]/, 1)[0] || '';
  if (!clean) return null;

  if (clean.startsWith('/')) return canonicalPath(clean);

  const normalized = normalizePagePath(fromPagePath);
  const parts = normalized.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  // `/about.html` is a file: its relative links resolve from the directory that
  // holds it. `/about/` is a directory and is already the base.
  if (/\.html?$/i.test(normalized)) parts.pop();

  for (const part of clean.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      parts.pop();
      continue;
    }
    parts.push(part);
  }

  return canonicalPath(`/${parts.join('/')}`);
}

/** Compare paths without caring about `/index.html` or a trailing slash. */
export function canonicalPath(path: string): string {
  let value = (path || '/').split(/[?#]/, 1)[0] || '/';
  value = `/${value.replace(/^\/+/, '')}`.replace(/\/{2,}/g, '/').toLowerCase();
  if (value.endsWith('/index.html')) value = value.slice(0, -'index.html'.length);
  if (value === '') value = '/';
  if (!/\.html?$/.test(value) && !value.endsWith('/')) value = `${value}/`;
  return value;
}

function isPageMeta(value: unknown): value is PageMeta {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<PageMeta>;
  return (
    typeof record.name === 'string' &&
    typeof record.path === 'string' &&
    typeof record.title === 'string'
  );
}

function safePagePath(value: string | undefined, fallback: string): string {
  if (!value) return normalizePagePath(fallback);
  try {
    return normalizePagePath(value);
  } catch {
    return normalizePagePath(fallback);
  }
}

function sameMeta(a: PageMeta, b: PageMeta): boolean {
  return (
    a.name === b.name &&
    a.path === b.path &&
    a.title === b.title &&
    JSON.stringify(a.source ?? null) === JSON.stringify(b.source ?? null)
  );
}

function readAttributes(component: any): Record<string, unknown> {
  try {
    const attrs = component.getAttributes?.() ?? component.get('attributes') ?? {};
    return { ...attrs };
  } catch {
    return {};
  }
}

export function componentText(component: any): string {
  const own = component.get?.('content');
  if (own != null && String(own).trim()) return String(own).trim().slice(0, 80);

  const parts: string[] = [];
  for (const child of walkComponents(component)) {
    const content = child.get?.('content');
    if (content != null && String(content).trim()) parts.push(String(content).trim());
    if (parts.join(' ').length >= 80) break;
  }
  return parts.join(' ').slice(0, 80);
}

export function* walkComponents(root: GjsComponent | undefined): Generator<any> {
  if (!root) return;
  const stack: any[] = [];
  const collection = safeComponents(root);
  for (let index = collection.length - 1; index >= 0; index -= 1) {
    stack.push(collection[index]);
  }

  while (stack.length) {
    const component = stack.pop()!;
    yield component;
    const children = safeComponents(component);
    for (let index = children.length - 1; index >= 0; index -= 1) {
      stack.push(children[index]);
    }
  }
}

function safeComponents(component: any): any[] {
  try {
    const collection = component?.components?.();
    if (!collection || !collection.length) return [];
    const out: any[] = [];
    collection.forEach((child: any) => out.push(child));
    return out;
  } catch {
    return [];
  }
}

function cloneComponents(root: GjsComponent | undefined): unknown {
  if (!root) return undefined;
  const serialized: unknown[] = [];
  for (const child of safeComponents(root)) {
    serialized.push(typeof child.toJSON === 'function' ? child.toJSON() : structuredClone(child));
  }
  return serialized;
}

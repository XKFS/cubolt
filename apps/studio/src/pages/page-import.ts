/**
 * Turn files and captured URLs into additional site pages.
 *
 * The editor stores one component tree per page, so importing a page is mostly
 * a parsing job: keep the body, remember the head metadata for export, and
 * merge the stylesheet into the site stylesheet.
 */

import {
  addPage,
  pageOutputFile,
  readPageEntries,
  selectPage,
  setPageMeta,
  type EditorLike,
  type PageSourceMeta,
} from './page-model';

export interface ImportedPage {
  name: string;
  path: string;
  title: string;
  /** Body markup, ready for `Pages.add({ component })`. */
  bodyHtml: string;
  css: string;
  source: PageSourceMeta;
}

export interface ParsePageOptions {
  path: string;
  name?: string;
  title?: string;
  css?: string;
  finalUrl?: string;
}

/** Split a full HTML document into the parts the page model needs. */
export function parsePageDocument(html: string, options: ParsePageOptions): ImportedPage {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const head = doc.head;
  const title =
    options.title?.trim() ||
    doc.title.trim() ||
    options.name?.trim() ||
    titleFromPath(options.path);

  const language = doc.documentElement.getAttribute('lang')?.trim() || 'en';
  const baseHref = doc.querySelector('base[href]')?.getAttribute('href')?.trim() || '';
  const headHtml = head
    ? Array.from(head.children)
        .filter((element) => !/^(TITLE|BASE|STYLE|SCRIPT)$/i.test(element.tagName))
        .map((element) => element.outerHTML)
        .join('\n')
    : '';

  return {
    name: options.name?.trim() || title,
    path: options.path,
    title,
    bodyHtml: doc.body?.innerHTML ?? '',
    css: options.css ?? '',
    source: {
      headHtml,
      baseHref,
      language,
      finalUrl: options.finalUrl || '',
    },
  };
}

/** Page URL for a file relative to an imported folder root. */
export function pagePathFromFile(relativePath: string): string {
  const clean = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean) return '/';

  const parts = clean.split('/');
  const file = parts.pop() ?? '';
  if (/^index\.html?$/i.test(file)) {
    return parts.length ? `/${parts.join('/')}/` : '/';
  }
  return `/${[...parts, file].join('/')}`;
}

/** Page name for a file: `about/index.html` -> `About`. */
export function pageNameFromFile(relativePath: string): string {
  const clean = relativePath.replace(/\\/g, '/');
  const parts = clean.split('/').filter(Boolean);
  let file = parts.pop() ?? clean;
  if (/^index\.html?$/i.test(file)) file = parts.pop() ?? 'Home';
  const stem = file.replace(/\.html?$/i, '').replace(/[-_]+/g, ' ');
  return stem.replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Home';
}

/**
 * Append stylesheet text without repeating blocks that are already present.
 * Top-level blocks (`selector { … }`, `@media { … }`) are compared as-is; this
 * is deliberately simpler than parsing CSS and is enough for imports.
 */
export function mergeCss(existing: string, incoming: string): string {
  const current = (existing || '').trim();
  const addition = topLevelBlocks(incoming).filter((block) => {
    const normalized = normalizeCss(block);
    return normalized && !normalizeCss(current).includes(normalized);
  });

  return [current, ...addition].filter(Boolean).join('\n\n');
}

function topLevelBlocks(css: string): string[] {
  const blocks: string[] = [];
  let depth = 0;
  let start = 0;
  let quote: string | null = null;
  let comment = false;

  for (let index = 0; index < css.length; index += 1) {
    const character = css[index];
    const next = css[index + 1];

    if (comment) {
      if (character === '*' && next === '/') {
        comment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (character === '\\') index += 1;
      else if (character === quote) quote = null;
      continue;
    }

    if (character === '/' && next === '*') {
      comment = true;
      index += 1;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }
    if (character === '{') depth += 1;
    else if (character === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        const block = css.slice(start, index + 1).trim();
        if (block) blocks.push(block);
        start = index + 1;
      }
    } else if (character === ';' && depth === 0) {
      const statement = css.slice(start, index + 1).trim();
      if (statement && !statement.startsWith('@charset')) blocks.push(statement);
      start = index + 1;
    }
  }

  const tail = css.slice(start).trim();
  if (tail) blocks.push(tail);
  return blocks;
}

function normalizeCss(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};:,])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function titleFromPath(pagePath: string): string {
  const file = pageOutputFile(pagePath);
  const parts = file.split('/');
  let name = parts.pop() ?? 'Home';
  if (/^index\.html?$/i.test(name)) name = parts.pop() ?? 'Home';
  const stem = name.replace(/\.html?$/i, '').replace(/[-_]+/g, ' ');
  return stem.replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Home';
}

/**
 * Add imported pages to the current project.
 *
 * A brand-new project has one empty `/` page. Importing a site should use that
 * page for its home page instead of leaving a stray starter page next to it, so
 * the first root page replaces the placeholder. Everything else is appended.
 */
export function insertImportedPages(
  editor: EditorLike | null | undefined,
  pages: ImportedPage[],
  options: { replaceFirst?: boolean } = {},
): number {
  if (!editor || !pages.length) return 0;

  const entries = readPageEntries(editor);
  const currentStyle = String(editor.getStyle?.() ?? '');
  let start = 0;
  let inserted = 0;
  let firstId: string | undefined;

  if (
    options.replaceFirst &&
    entries.length === 1 &&
    entries[0].path === '/' &&
    pages[0].path === '/'
  ) {
    const page = pages[0];
    selectPage(editor, entries[0].id);
    editor.setComponents(page.bodyHtml);
    setPageMeta(editor, entries[0].id, {
      name: page.name,
      path: page.path,
      title: page.title,
      source: page.source,
    });
    firstId = entries[0].id;
    start = 1;
    inserted = 1;
  }

  for (const page of pages.slice(start)) {
    const created = addPage(editor, {
      name: page.name,
      path: page.path,
      html: page.bodyHtml,
      select: false,
    });
    if (!created) continue;
    setPageMeta(editor, created.id, { title: page.title, source: page.source });
    firstId ??= created.id;
    inserted += 1;
  }

  const incomingCss = pages.map((page) => page.css).filter(Boolean).join('\n\n');
  if (incomingCss) editor.setStyle?.(mergeCss(currentStyle, incomingCss));

  if (firstId) selectPage(editor, firstId);
  return inserted;
}

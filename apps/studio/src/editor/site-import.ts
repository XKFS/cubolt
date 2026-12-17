/**
 * Turn an existing HTML page into something GrapesJS can edit.
 *
 * A page in the file explorer is not a Cubolt project: its CSS lives in linked
 * files and its scripts expect the real page. GrapesJS wants the markup and the
 * CSS as two strings. This module reads the document, inlines the local
 * stylesheets (so their rules become editable class rules in the canvas), drops
 * the scripts (they would run against a half-rendered canvas), and leaves
 * remote stylesheets such as web fonts in the head so the canvas still loads
 * them.
 *
 * Nothing here writes to disk. The imported page is an unsaved Cubolt document
 * until the user saves or exports it.
 */

export interface SiteFileContent {
  content: string;
  kind?: string;
}

export type SiteFileReader = (filePath: string) => Promise<SiteFileContent>;

export interface SiteDocument {
  /** Full HTML document, ready for `editor.setComponents(html, { asDocument: true })`. */
  html: string;
  /** All inline and locally linked CSS, joined. */
  css: string;
  /** Base file name without its extension. */
  name: string;
  /** Local stylesheet paths that were read and inlined. */
  stylesheets: string[];
  /** Local stylesheet paths that could not be read. */
  missing: string[];
}

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const WINDOWS_ABSOLUTE = /^[a-zA-Z]:[\\/]/;

export async function readSiteDocument(
  filePath: string,
  html: string,
  readFile: SiteFileReader,
): Promise<SiteDocument> {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const cssParts: string[] = [];
  const stylesheets: string[] = [];
  const missing: string[] = [];

  for (const style of Array.from(doc.querySelectorAll('style'))) {
    const text = style.textContent?.trim();
    if (text) cssParts.push(stripCharset(text));
    style.remove();
  }

  for (const link of Array.from(doc.querySelectorAll('link[href]'))) {
    if (!hasStylesheetRel(link)) continue;

    const href = (link.getAttribute('href') || '').trim();
    if (!isLocalHref(href)) continue;

    const target = resolveFrom(filePath, stripUrlDecorations(href));
    try {
      const file = await readFile(target);
      if (file.kind && file.kind !== 'text') {
        throw new Error(`${target} is not a text file.`);
      }
      cssParts.push(stripCharset(file.content));
      stylesheets.push(target);
    } catch {
      missing.push(target);
    }

    // Even a failed local link must not stay in the canvas: the iframe would
    // resolve it against the app origin and request the wrong URL.
    link.remove();
  }

  // Scripts are not executed by the GrapesJS parser, but they would be kept in
  // the exported head. Remove them now so the imported document is inert.
  doc.querySelectorAll('script').forEach((script) => script.remove());

  const root = doc.documentElement;
  const css = cssParts.filter(Boolean).join('\n\n');

  // Token-driven designs (Adminator included) put their colours under
  // `:root[data-theme="…"]` and normally set the attribute from a script.
  // Without it every `var(--…)` resolves to nothing in the canvas.
  if (root && !root.hasAttribute('data-theme') && /\[data-theme[\]=~|^$*]/.test(css)) {
    root.setAttribute('data-theme', 'light');
  }

  const doctype = /^\s*<!doctype/i.test(html) ? '<!DOCTYPE html>\n' : '';

  return {
    html: `${doctype}${root.outerHTML}`,
    css,
    name: fileBaseName(filePath),
    stylesheets,
    missing,
  };
}

function hasStylesheetRel(link: Element): boolean {
  const rel = (link.getAttribute('rel') || '').toLowerCase();
  return rel.split(/\s+/).includes('stylesheet');
}

/** Local hrefs are relative paths or absolute filesystem paths. */
function isLocalHref(href: string): boolean {
  if (!href || href.startsWith('#')) return false;
  // Protocol-relative URLs (`//cdn…`) belong to the network, not the disk.
  if (href.startsWith('//')) return false;
  if (WINDOWS_ABSOLUTE.test(href)) return true;
  if (href.startsWith('/') || href.startsWith('\\')) return true;
  return !SCHEME.test(href);
}

function stripUrlDecorations(href: string): string {
  const cut = href.search(/[?#]/);
  return cut < 0 ? href : href.slice(0, cut);
}

function stripCharset(css: string): string {
  return css.replace(/^\s*@charset\s+[^;]+;\s*/i, '');
}

export function fileBaseName(filePath: string): string {
  const name = filePath.split(/[\\/]/).pop() || filePath;
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Files that represent a whole page the designer can import. */
export function isHtmlPage(name: string): boolean {
  return /\.html?$/i.test(name);
}

export function resolveFrom(filePath: string, href: string): string {
  if (WINDOWS_ABSOLUTE.test(href) || href.startsWith('/') || href.startsWith('\\')) return href;

  const separator = filePath.includes('\\') ? '\\' : '/';
  const dir = dirname(filePath);
  const baseParts = dir ? dir.split(/[\\/]/) : [];

  for (const part of href.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (baseParts.length > 1) baseParts.pop();
      continue;
    }
    baseParts.push(part);
  }

  return baseParts.join(separator);
}

function dirname(filePath: string): string {
  const cut = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  return cut < 0 ? '' : filePath.slice(0, cut);
}

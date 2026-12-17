/**
 * Turn a live website into an editable mockup document.
 *
 * The renderer cannot fetch arbitrary origins, so the page and every linked
 * stylesheet arrive through the main process. Everything after that happens
 * here with DOMParser: stylesheets are inlined (so their rules become editable
 * class rules in GrapesJS), relative asset URLs are made absolute, and scripts,
 * event handlers and CSP directives are removed so the canvas stays inert.
 */

export interface RemoteFetcherResult {
  finalUrl: string;
  contentType: string;
  content: string;
  truncated: boolean;
}

export type RemoteFetcher = (url: string) => Promise<RemoteFetcherResult>;

export interface ClonedSite {
  /** The address the user typed. */
  url: string;
  /** The address after redirects. */
  finalUrl: string;
  title: string;
  /** Suggested project name (title or host). */
  name: string;
  html: string;
  css: string;
  stylesheets: string[];
  failedStylesheets: string[];
  warnings: string[];
}

export interface CloneOptions {
  onProgress?: (message: string) => void;
  maxStylesheets?: number;
  concurrency?: number;
}

const DEFAULT_MAX_STYLESHEETS = 24;
const DEFAULT_CONCURRENCY = 4;
const MAX_TITLE = 120;

const URL_ATTRIBUTES = new Set([
  'src',
  'href',
  'poster',
  'action',
  'formaction',
  'data-src',
  'data-href',
  'data-poster',
  'data-background',
  'xlink:href',
]);

export async function cloneSite(
  rawUrl: string,
  fetchRemote: RemoteFetcher,
  options: CloneOptions = {},
): Promise<ClonedSite> {
  const progress = options.onProgress ?? (() => undefined);
  const maxStylesheets = options.maxStylesheets ?? DEFAULT_MAX_STYLESHEETS;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;

  progress('Fetching the page…');
  const page = await fetchRemote(rawUrl);

  const contentType = (page.contentType || '').toLowerCase();
  if (contentType && !/html|xml/.test(contentType)) {
    throw new Error(`That address returned ${contentType.split(';')[0] || 'an unsupported file'}, not a web page.`);
  }
  if (!page.content.trim()) throw new Error('The page was empty.');

  const doc = new DOMParser().parseFromString(page.content, 'text/html');
  if (!doc.documentElement) throw new Error('The page could not be parsed.');

  const warnings: string[] = [];
  if (page.truncated) warnings.push('The page was larger than 5 MB and was truncated.');

  const finalUrl = page.finalUrl || rawUrl;
  const baseTag = doc.querySelector('base[href]');
  const baseHref = baseTag
    ? resolveUrl(baseTag.getAttribute('href') || '', finalUrl) || finalUrl
    : finalUrl;
  baseTag?.remove();

  // The mockup is static. Scripts, event handlers, CSP and embedded frames
  // would either run against a half-built canvas or block the assets we are
  // about to inline.
  const embeds = doc.querySelectorAll('iframe, frame, frameset, object, embed');
  if (embeds.length) warnings.push('Embedded frames were removed from the mockup.');
  embeds.forEach((node) => node.remove());
  doc
    .querySelectorAll('script, noscript, meta[http-equiv="content-security-policy" i], meta[http-equiv="refresh" i]')
    .forEach((node) => node.remove());

  const cssParts: string[] = [];
  const stylesheetLinks: string[] = [];

  for (const style of Array.from(doc.querySelectorAll('style'))) {
    const text = style.textContent?.trim();
    if (text) cssParts.push(absolutizeCss(stripCharset(text), baseHref));
    style.remove();
  }

  for (const link of Array.from(doc.querySelectorAll('link'))) {
    const rel = (link.getAttribute('rel') || '').toLowerCase().split(/\s+/);
    link.removeAttribute('integrity');
    link.removeAttribute('crossorigin');

    if (!rel.includes('stylesheet')) {
      if (rel.includes('preload') && (link.getAttribute('as') || '').toLowerCase() === 'script') {
        link.remove();
      }
      continue;
    }

    const href = link.getAttribute('href') || '';
    const absolute = resolveUrl(href, baseHref);
    link.remove();
    if (!absolute) continue;

    if (/^https?:/i.test(absolute)) stylesheetLinks.push(absolute);
    else if (/^data:/i.test(absolute)) {
      // Data stylesheets are already self-contained; put them back in the head.
      const replacement = doc.createElement('link');
      replacement.setAttribute('rel', 'stylesheet');
      replacement.setAttribute('href', absolute);
      doc.head?.appendChild(replacement);
    }
  }

  const uniqueLinks = [...new Set(stylesheetLinks)].slice(0, maxStylesheets);
  const skipped = new Set(stylesheetLinks.slice(maxStylesheets));

  const fetched = await mapLimit(uniqueLinks, concurrency, async (href) => {
    try {
      const sheet = await fetchRemote(href);
      return { href, css: sheet.content, truncated: sheet.truncated, error: null as string | null };
    } catch (error) {
      return { href, css: '', truncated: false, error: describeError(error) };
    }
  });

  const stylesheets: string[] = [];
  const failedStylesheets: string[] = [];

  for (const sheet of fetched) {
    if (sheet.error) {
      failedStylesheets.push(sheet.href);
      warnings.push(`Could not inline ${shortUrl(sheet.href)} (${sheet.error}).`);
      addStylesheetLink(doc, sheet.href);
      continue;
    }
    if (sheet.truncated) warnings.push(`${shortUrl(sheet.href)} was truncated at 5 MB.`);
    cssParts.push(`/* ${sheet.href} */\n${absolutizeCss(stripCharset(sheet.css), sheet.href)}`);
    stylesheets.push(sheet.href);
  }

  for (const href of skipped) {
    addStylesheetLink(doc, href);
    warnings.push(`${shortUrl(href)} was left as a live link (too many stylesheets).`);
  }

  progress('Making asset URLs absolute…');
  for (const element of Array.from(doc.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value;

      if (name.startsWith('on')) {
        element.removeAttribute(attribute.name);
        continue;
      }

      if (name === 'srcset' || name === 'imagesrcset') {
        element.setAttribute(attribute.name, rewriteSrcset(value, baseHref));
        continue;
      }

      if (name === 'style') {
        element.setAttribute(attribute.name, absolutizeCss(value, baseHref));
        continue;
      }

      if (!URL_ATTRIBUTES.has(name)) continue;

      if (/^\s*javascript:/i.test(value)) {
        element.removeAttribute(attribute.name);
        continue;
      }

      const absolute = resolveUrl(value, baseHref);
      if (absolute) element.setAttribute(attribute.name, absolute);
    }
  }

  // A form action would navigate the canvas; keep the markup but make it inert.
  doc.querySelectorAll('form').forEach((form) => {
    form.removeAttribute('action');
    form.removeAttribute('method');
  });

  progress('Preparing the editable document…');
  const title = pageTitle(doc, finalUrl);
  const doctype = '<!DOCTYPE html>\n';

  return {
    url: rawUrl,
    finalUrl,
    title,
    name: cleanName(title || hostOf(finalUrl) || 'Website mockup'),
    html: `${doctype}${doc.documentElement.outerHTML}`,
    css: cssParts.filter(Boolean).join('\n\n'),
    stylesheets,
    failedStylesheets,
    warnings: [...new Set(warnings)],
  };
}

function addStylesheetLink(doc: Document, href: string): void {
  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.setAttribute('href', href);
  doc.head?.appendChild(link);
}

function pageTitle(doc: Document, finalUrl: string): string {
  const candidates = [
    doc.querySelector('title')?.textContent,
    doc.querySelector('meta[property="og:title"]')?.getAttribute('content'),
    doc.querySelector('h1')?.textContent,
    hostOf(finalUrl),
  ];

  for (const candidate of candidates) {
    const text = (candidate || '').replace(/\s+/g, ' ').trim();
    if (text) return text.slice(0, MAX_TITLE);
  }
  return 'Website mockup';
}

function cleanName(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Website mockup';
}

export function resolveUrl(value: string, base: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  if (/^(data|mailto|tel|blob|about|javascript|vbscript):/i.test(trimmed)) return null;
  try {
    return new URL(trimmed, base).href;
  } catch {
    return null;
  }
}

export function rewriteSrcset(value: string, base: string): string {
  return value
    .split(',')
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return '';
      const space = trimmed.search(/\s/);
      const url = space < 0 ? trimmed : trimmed.slice(0, space);
      const descriptor = space < 0 ? '' : trimmed.slice(space);
      const absolute = resolveUrl(url, base);
      return `${absolute ?? url}${descriptor}`;
    })
    .filter(Boolean)
    .join(', ');
}

/** Rewrite url(...) and @import references so the inlined CSS still resolves. */
export function absolutizeCss(css: string, base: string): string {
  return css
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, quote: string, value: string) => {
      const absolute = resolveUrl(value, base);
      return absolute ? `url(${quote}${absolute}${quote})` : match;
    })
    .replace(
      /@import\s+(['"])([^'"]+)\1/gi,
      (match, quote: string, value: string) => {
        const absolute = resolveUrl(value, base);
        return absolute ? `@import ${quote}${absolute}${quote}` : match;
      },
    );
}

function stripCharset(css: string): string {
  return css.replace(/^\s*@charset\s+[^;]+;\s*/i, '');
}

function shortUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.host}${url.pathname === '/' ? '' : url.pathname}`;
  } catch {
    return value;
  }
}

function hostOf(value: string): string {
  try {
    return new URL(value).host;
  } catch {
    return value;
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error ?? 'unknown error');
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let index = 0;

  const worker = async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await task(items[current]);
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

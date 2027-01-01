import { collectCssRules, collectUsage, serializeCss } from './css';
import { buildHtmlTree, formatHtml } from './html';
import type { Diagnostic, ExportOptions, ExportResult, GjsComponent, GjsEditor, HtmlNode } from './types';

const DEFAULT_INDENT = '  ';
const DEFAULT_WIDTH = 100;

/**
 * Produce clean HTML and CSS from the current editor document.
 *
 * The output contract is covered by the engine test suite.
 */
export function exportSite(editor: GjsEditor, options: ExportOptions = {}): ExportResult {
  const indent = options.indent ?? DEFAULT_INDENT;
  const maxWidth = options.maxWidth ?? DEFAULT_WIDTH;
  const diagnostics: Diagnostic[] = [];

  const wrapper = options.root ?? editor.getWrapper();
  const components: GjsComponent[] = [];
  if (wrapper) {
    const collection = wrapper.components();
    collection?.forEach((component) => components.push(component));
  }

  // CSS is collected first because the HTML exporter needs to know which
  // generated IDs are actually referenced by an #id rule.
  const cssRules = collectCssRules(editor, diagnostics);

  const idsUsedByRules = new Set<string>();
  for (const rule of cssRules) {
    for (const selector of rule.selectors) {
      for (const match of selector.matchAll(/#([a-zA-Z_][\w-]*)/g)) {
        idsUsedByRules.add(match[1]);
      }
    }
  }

  const nodes = buildHtmlTree(components, {
    idsUsedByRules,
    diagnostics,
    linkMapper: options.linkMapper,
  });
  const usage = collectUsage(nodes);

  const cssResult = serializeCss(
    cssRules,
    { indent, keepUnused: options.keepUnusedCss ?? true },
    usage,
  );
  diagnostics.push(...cssResult.diagnostics);

  const fragment = formatHtml(nodes, { indent, maxWidth });

  const html = options.document
    ? wrapDocument(fragment, cssResult.css, {
        title: options.title ?? 'Untitled page',
        language: options.language ?? 'en',
        indent,
        headHtml: options.headHtml,
        baseHref: options.baseHref,
        cssMode: options.cssMode ?? 'inline',
        stylesheetHref: options.stylesheetHref ?? 'styles.css',
      })
    : fragment;

  return {
    html,
    css: cssResult.css,
    diagnostics: dedupeDiagnostics(diagnostics),
  };
}

interface WrapDocumentOptions {
  title: string;
  language: string;
  indent: string;
  headHtml?: string;
  baseHref?: string;
  cssMode: 'inline' | 'link' | 'none';
  stylesheetHref: string;
}

function wrapDocument(body: string, css: string, opts: WrapDocumentOptions): string {
  const { indent } = opts;
  const i2 = indent.repeat(1);
  const i4 = indent.repeat(2);
  const bodyBlock = indentBlock(body.replace(/\n+$/, ''), i4);
  const styleBlock = styleBlockFor(css, opts, i4);

  if (opts.headHtml?.trim()) {
    return wrapCapturedDocument(bodyBlock, styleBlock, opts, i2, i4);
  }

  return [
    '<!doctype html>',
    `<html lang="${opts.language}">`,
    `${i2}<head>`,
    `${i4}<meta charset="utf-8">`,
    `${i4}<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `${i4}<title>${escapeHtml(opts.title)}</title>`,
    styleBlock.trimEnd(),
    `${i2}</head>`,
    `${i2}<body>`,
    bodyBlock,
    `${i2}</body>`,
    '</html>',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

function styleBlockFor(css: string, opts: WrapDocumentOptions, i4: string): string {
  if (opts.cssMode === 'none') return '';
  if (opts.cssMode === 'link') {
    return `${i4}<link rel="stylesheet" href="${escapeAttr(opts.stylesheetHref)}">\n`;
  }
  return css.trim()
    ? `${i4}<style>\n${indentBlock(css.replace(/\n+$/, ''), opts.indent.repeat(3))}\n${i4}</style>\n`
    : '';
}

/**
 * Keep the metadata a rendered capture saw (description, favicon, fonts,
 * preloads, manifest) while replacing the parts the exporter owns: base, title,
 * inline CSS and scripts.
 */
function wrapCapturedDocument(
  bodyBlock: string,
  styleBlock: string,
  opts: WrapDocumentOptions,
  i2: string,
  i4: string,
): string {
  const head = stripManagedHead(opts.headHtml ?? '');
  const base = opts.baseHref ? `${i4}<base href="${escapeAttr(opts.baseHref)}">` : '';
  const charset = /<meta[^>]+charset/i.test(head) ? '' : `${i4}<meta charset="utf-8">`;
  const viewport = /<meta[^>]+name=["']viewport["']/i.test(head)
    ? ''
    : `${i4}<meta name="viewport" content="width=device-width, initial-scale=1">`;
  const title = `${i4}<title>${escapeHtml(opts.title)}</title>`;
  const metadata = head
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `${i4}${line}`)
    .join('\n');

  return [
    '<!doctype html>',
    `<html lang="${opts.language}">`,
    `${i2}<head>`,
    base,
    charset,
    viewport,
    title,
    metadata,
    styleBlock.trimEnd(),
    `${i2}</head>`,
    `${i2}<body>`,
    bodyBlock,
    `${i2}</body>`,
    '</html>',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

function stripManagedHead(head: string): string {
  return head
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .trim();
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function indentBlock(text: string, prefix: string): string {
  return text
    .split('\n')
    .map((line) => (line.trim() ? prefix + line : line))
    .join('\n');
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function dedupeDiagnostics(list: Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  const out: Diagnostic[] = [];
  for (const item of list) {
    const key = `${item.code}|${item.selector ?? ''}|${item.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Convenience re-exports for tests and the studio                     */
/* ------------------------------------------------------------------ */

export type { Diagnostic, ExportOptions, ExportResult, HtmlNode };

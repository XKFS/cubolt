/**
 * Multi-page export.
 *
 * Each page is exported as its own document with the shared stylesheet
 * inlined, internal links rewritten to bundle-relative URLs, and the captured
 * head metadata of that page kept. The result is a plain static folder:
 *
 *   index.html
 *   about/index.html
 *   contact/index.html
 *
 * The single-page path in `useDesktopProject` is unchanged; this module is only
 * used when the project has two or more pages.
 */

import { exportSite } from '@cubolt/engine';
import type { GjsEditor } from '@cubolt/engine';
import {
  pageOutputFile,
  readPageEntries,
  relativePageLink,
  resolveHrefToPage,
} from '../pages/page-model';
import type { PageEntry } from '../pages/page-model';

export interface ExportFile {
  path: string;
  content: string;
}

export interface ExportBundle {
  files: ExportFile[];
  pageCount: number;
}

export function exportPageBundle(editor: GjsEditor, fallbackTitle: string): ExportBundle {
  const pages = readPageEntries(editor);
  const files: ExportFile[] = [];

  for (const page of pages) {
    const result = exportSite(editor, {
      document: true,
      root: page.root,
      title: page.title || page.name || fallbackTitle,
      language: page.source?.language || 'en',
      headHtml: page.source?.headHtml,
      baseHref: './',
      linkMapper: ({ href, pageId }) => rewriteHref(href, pageId, page, pages),
    });

    files.push({
      path: pageOutputFile(page.path),
      content: result.html,
    });
  }

  return { files, pageCount: pages.length };
}

function rewriteHref(
  href: string,
  marker: string | undefined,
  from: PageEntry,
  pages: PageEntry[],
): string | undefined {
  if (!href) return undefined;

  const target =
    (marker && pages.find((page) => page.id === marker)) ||
    resolveHrefToPage(href, from.path, pages);
  if (!target) return undefined;

  const suffix = suffixOf(href);
  return `${relativePageLink(from.path, target.path)}${suffix}`;
}

/** Keep `?query` and `#fragment` when rewriting the path. */
function suffixOf(href: string): string {
  const index = href.search(/[?#]/);
  return index < 0 ? '' : href.slice(index);
}

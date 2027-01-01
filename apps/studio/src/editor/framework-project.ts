import type { GjsEditor } from '@cubolt/engine';
import {
  buildFormatExport,
  exportPagesForEditor,
  frameworkPageFile,
  frameworkStyleFile,
  isFrameworkFormat,
  planPages,
} from './export-formats';
import type { ExportFile, ExportFormatId, FrameworkFormatId } from './export-formats';
import { frameworkTemplateToHtml } from './export-convert';
import { readPageEntries, selectPage } from '../pages/page-model';

/**
 * Source files of a framework project generated from the live canvas.
 * `files` is derived from the editor document and regenerated after edits;
 * `edited` lists hand-edited scaffold files the canvas must not overwrite.
 */
export interface FrameworkProject {
  format: FrameworkFormatId;
  files: ExportFile[];
  edited?: string[];
}

export type FrameworkFileRole = 'template' | 'style' | 'config' | 'scaffold';

export interface FrameworkPageFile {
  pageId?: string;
  pagePath: string;
  filePath: string;
  componentName: string;
}

export interface FrameworkEditOptions {
  title?: string;
  source?: { language?: string; headHtml?: string };
}

export interface FrameworkEditResult {
  project: FrameworkProject;
  role: FrameworkFileRole;
  /** True when the edit was parsed back into the editor document. */
  applied: boolean;
}

const CONFIG_FILES: Record<FrameworkFormatId, Set<string>> = {
  react: new Set(['package.json', 'index.html', 'vite.config.js', 'src/main.jsx']),
  vue: new Set(['package.json', 'index.html', 'vite.config.js', 'src/main.js']),
  nextjs: new Set(['package.json', 'app/layout.jsx']),
  svelte: new Set(['package.json', 'index.html', 'vite.config.js', 'src/main.js']),
  angular: new Set([
    'package.json',
    'angular.json',
    'tsconfig.json',
    'tsconfig.app.json',
    'src/index.html',
    'src/main.ts',
    'src/app/app.config.ts',
  ]),
};

export function generateFrameworkProject(
  editor: GjsEditor,
  format: FrameworkFormatId,
  title: string,
  source?: { language?: string; headHtml?: string },
): FrameworkProject {
  const pages = exportPagesForEditor(editor, title, source);
  const built = buildFormatExport(format, editor, pages, title);
  return { format, files: built.files ?? [] };
}

/**
 * Keep hand-edited scaffold files when the canvas regenerates the project.
 * Template and style files are always regenerated from the canvas; unedited
 * scaffold files update so new pages still get their routes and config.
 */
export function mergeFrameworkProject(
  next: FrameworkProject,
  previous: FrameworkProject | null,
): FrameworkProject {
  if (!previous || previous.format !== next.format) return next;
  const prior = new Map(previous.files.map((file) => [file.path, file.content]));
  const kept = (previous.edited ?? []).filter(
    (filePath) => prior.has(filePath) && next.files.some((file) => file.path === filePath),
  );
  if (!kept.length) return next;
  const keptSet = new Set(kept);
  return {
    format: next.format,
    edited: kept,
    files: next.files.map((file) =>
      keptSet.has(file.path) ? { ...file, content: prior.get(file.path) ?? file.content } : file,
    ),
  };
}

export function isFrameworkConfigFile(format: FrameworkFormatId, filePath: string): boolean {
  return CONFIG_FILES[format]?.has(filePath) ?? false;
}

export function frameworkPageFiles(
  editor: GjsEditor,
  format: FrameworkFormatId,
  title: string,
  source?: { language?: string; headHtml?: string },
): FrameworkPageFile[] {
  const planned = planPages(exportPagesForEditor(editor, title, source));
  const multi = planned.length > 1;
  return planned.map((page) => ({
    pageId: page.id,
    pagePath: page.path,
    filePath: frameworkPageFile(format, page, multi),
    componentName: page.componentName,
  }));
}

export function frameworkFileRole(
  editor: GjsEditor | null | undefined,
  format: FrameworkFormatId,
  filePath: string,
  title = 'Example',
  source?: { language?: string; headHtml?: string },
): FrameworkFileRole {
  if (filePath === frameworkStyleFile(format)) return 'style';
  if (isFrameworkConfigFile(format, filePath)) return 'config';
  if (editor) {
    const files = frameworkPageFiles(editor, format, title, source);
    if (files.some((file) => file.filePath === filePath)) return 'template';
  }
  return 'scaffold';
}

export function frameworkTemplateSourceToHtml(
  format: FrameworkFormatId,
  content: string,
): string | null {
  if (format === 'react' || format === 'nextjs') return frameworkTemplateToHtml('jsx', content);
  if (format === 'vue') return frameworkTemplateToHtml('vue', content);
  if (format === 'svelte') return frameworkTemplateToHtml('svelte', content);
  return frameworkTemplateToHtml('angular', content);
}

/**
 * Update one source file. Template files are converted back into canvas HTML
 * and style files replace the canvas stylesheet; config files only change the
 * generated project source. Unsupported template syntax is kept in the file
 * without touching the canvas.
 */
export function applyFrameworkFileEdit(
  editor: GjsEditor,
  project: FrameworkProject,
  filePath: string,
  content: string,
  options: FrameworkEditOptions = {},
): FrameworkEditResult {
  const files = project.files.map((file) =>
    file.path === filePath ? { ...file, content } : file,
  );
  const title = options.title ?? 'Untitled';
  const role = frameworkFileRole(editor, project.format, filePath, title, options.source);
  if (!project.files.some((file) => file.path === filePath)) {
    return { project: { format: project.format, files, edited: project.edited }, role, applied: false };
  }

  const finish = (applied: boolean): FrameworkEditResult => {
    const edited = new Set(project.edited ?? []);
    // Scaffold files and unparsed templates live only in the project source.
    if (role === 'config' || role === 'scaffold' || !applied) edited.add(filePath);
    else edited.delete(filePath);
    const list = [...edited].sort();
    const next: FrameworkProject = list.length
      ? { format: project.format, files, edited: list }
      : { format: project.format, files };
    return { project: next, role, applied };
  };

  const anyEditor = editor as any;
  if (role === 'style') {
    try {
      anyEditor.setStyle?.(content);
      return finish(true);
    } catch (error) {
      console.error('[cubolt] could not apply stylesheet edit to the canvas', error);
      return finish(false);
    }
  }

  if (role === 'template') {
    const html = frameworkTemplateSourceToHtml(project.format, content);
    if (html === null) return finish(false);

    const target = frameworkPageFiles(editor, project.format, title, options.source).find(
      (file) => file.filePath === filePath,
    );
    if (!target) return finish(false);

    try {
      const entries = readPageEntries(editor);
      const page =
        entries.find((entry) => entry.id === target.pageId) ??
        entries.find((entry) => entry.path === target.pagePath);
      if (!page) return finish(false);
      selectPage(editor, page.id);
      anyEditor.setComponents?.(html);
      return finish(true);
    } catch (error) {
      console.error('[cubolt] could not apply component edit to the canvas', error);
      return finish(false);
    }
  }

  return finish(false);
}

export function preferredFrameworkFile(project: FrameworkProject): string {
  const paths = project.files.map((file) => file.path);
  const candidates: Record<FrameworkFormatId, string[]> = {
    react: ['src/pages/HomePage.jsx', 'src/App.jsx'],
    vue: ['src/pages/HomePage.vue', 'src/App.vue'],
    nextjs: ['app/page.jsx'],
    svelte: ['src/pages/HomePage.svelte', 'src/App.svelte'],
    angular: [
      'src/app/pages/home-page.component.html',
      'src/app/app.component.html',
      'src/app/app.component.ts',
    ],
  };
  for (const candidate of candidates[project.format]) {
    if (paths.includes(candidate)) return candidate;
  }
  return paths[0] ?? '';
}

export function isFrameworkProject(value: unknown): value is FrameworkProject {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<FrameworkProject>;
  return (
    typeof record.format === 'string' &&
    isFrameworkFormat(record.format as ExportFormatId) &&
    Array.isArray(record.files) &&
    record.files.every(
      (file) =>
        Boolean(file) &&
        typeof file === 'object' &&
        typeof (file as ExportFile).path === 'string' &&
        typeof (file as ExportFile).content === 'string',
    ) &&
    (record.edited === undefined ||
      (Array.isArray(record.edited) &&
        record.edited.every((filePath) => typeof filePath === 'string')))
  );
}

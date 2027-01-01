import { previewExportFiles } from '../editor/export-formats';
import type { ExportFormatId } from '../editor/export-formats';
import { EXAMPLE_SITE } from './templates';

export type StarterId = 'website' | 'vanilla' | 'react' | 'vue' | 'nextjs' | 'svelte' | 'angular';

export type PaneId =
  | StarterId
  | 'recent'
  | 'resume'
  | 'folder'
  | 'import'
  | 'project'
  | 'capture';

export interface ProjectStarter {
  id: StarterId;
  /** Left navigation label. */
  label: string;
  /** One-line qualifier under the label. */
  sub: string;
  kind: 'Website' | 'Static site' | 'Framework';
  /** Right pane heading. */
  title: string;
  description: string;
  /** Export format selected by default after the project is created. */
  format: ExportFormatId;
  /** Files written by that export format for the example site. */
  files: string[];
  hint: string;
}

const EXAMPLE_PAGES = [{ path: '/', title: EXAMPLE_SITE.name }];

function starter(
  input: Omit<ProjectStarter, 'files'>,
): ProjectStarter {
  return {
    ...input,
    files: previewExportFiles(input.format, EXAMPLE_PAGES, 'index'),
  };
}

export const PROJECT_STARTERS: ProjectStarter[] = [
  starter({
    id: 'website',
    label: 'Website',
    sub: 'Basic HTML',
    kind: 'Website',
    title: 'Basic HTML website',
    description: EXAMPLE_SITE.description,
    format: 'single-html',
    hint: 'Exports as one HTML file by default. Other formats are available on export.',
  }),
  starter({
    id: 'vanilla',
    label: 'Vanilla',
    sub: 'HTML + CSS',
    kind: 'Static site',
    title: 'HTML + CSS website',
    description: 'The example website as separate HTML pages and one shared styles.css file.',
    format: 'html-css',
    hint: 'Each page links styles.css. Other formats are available on export.',
  }),
  starter({
    id: 'react',
    label: 'React',
    sub: 'Vite',
    kind: 'Framework',
    title: 'React + Vite',
    description: 'The example website as a React + Vite project; source files update with every canvas edit.',
    format: 'react',
    hint: 'Run npm install, then npm run dev.',
  }),
  starter({
    id: 'vue',
    label: 'Vue',
    sub: 'Vite',
    kind: 'Framework',
    title: 'Vue + Vite',
    description: 'The example website as a Vue + Vite project; source files update with every canvas edit.',
    format: 'vue',
    hint: 'Run npm install, then npm run dev.',
  }),
  starter({
    id: 'nextjs',
    label: 'Next.js',
    sub: 'App Router',
    kind: 'Framework',
    title: 'Next.js App Router',
    description: 'The example website as a Next.js App Router project; source files update with every canvas edit.',
    format: 'nextjs',
    hint: 'Run npm install, then npm run dev.',
  }),
  starter({
    id: 'svelte',
    label: 'Svelte',
    sub: 'Vite',
    kind: 'Framework',
    title: 'Svelte + Vite',
    description: 'The example website as a Svelte + Vite project; source files update with every canvas edit.',
    format: 'svelte',
    hint: 'Run npm install, then npm run dev.',
  }),
  starter({
    id: 'angular',
    label: 'Angular',
    sub: 'Standalone',
    kind: 'Framework',
    title: 'Angular',
    description: 'The example website as an Angular project; source files update with every canvas edit.',
    format: 'angular',
    hint: 'Run npm install, then npm run dev.',
  }),
];

export function starterById(id: PaneId): ProjectStarter | undefined {
  return PROJECT_STARTERS.find((entry) => entry.id === id);
}

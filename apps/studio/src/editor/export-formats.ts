/**
 * Export formats for the Export dialog.
 *
 * The studio owns the project metadata and per-page options; this module turns
 * the engine's clean HTML/CSS into either a static HTML bundle or a small
 * framework project. Multi-page links are rewritten once so the same page
 * model works for every format.
 */

import { exportSite, slugify } from '@cubolt/engine';
import type { GjsEditor } from '@cubolt/engine';
import { exportPageBundle, suffixOf } from './export-pages';
import {
  htmlToAngularTemplate,
  htmlToJsx,
  htmlToSvelteTemplate,
  htmlToVueTemplate,
} from './export-convert';
import {
  canonicalPath,
  internalHrefPath,
  normalizePagePath,
  pageOutputFile,
  readPageEntries,
} from '../pages/page-model';

export type ExportFormatId =
  | 'single-html'
  | 'html-css'
  | 'react'
  | 'vue'
  | 'nextjs'
  | 'svelte'
  | 'angular';

export type FrameworkFormatId = 'react' | 'vue' | 'nextjs' | 'svelte' | 'angular';

export const FRAMEWORK_FORMAT_IDS: FrameworkFormatId[] = [
  'react',
  'vue',
  'nextjs',
  'svelte',
  'angular',
];

export function isFrameworkFormat(format: ExportFormatId): format is FrameworkFormatId {
  return (FRAMEWORK_FORMAT_IDS as ExportFormatId[]).includes(format);
}

export interface ExportFormatDefinition {
  id: ExportFormatId;
  shortLabel: string;
  label: string;
  description: string;
  kind: string;
}

export const EXPORT_FORMATS: ExportFormatDefinition[] = [
  {
    id: 'single-html',
    shortLabel: 'Single HTML',
    label: 'Single HTML file',
    description:
      'A complete .html document per page with the CSS inside a <style> tag. Best for sharing a page or dropping it onto any host.',
    kind: 'Self-contained',
  },
  {
    id: 'html-css',
    shortLabel: 'HTML + CSS',
    label: 'HTML + CSS files',
    description:
      'Separate .html pages and one shared styles.css file, linked from every page. Best for hand-editing or static hosting.',
    kind: 'Static site',
  },
  {
    id: 'react',
    shortLabel: 'React',
    label: 'React + Vite',
    description:
      'A runnable Vite project with JSX pages, React Router for multi-page sites, and a shared stylesheet.',
    kind: 'Framework project',
  },
  {
    id: 'vue',
    shortLabel: 'Vue',
    label: 'Vue + Vite',
    description:
      'A runnable Vite project with single-file component pages, Vue Router for multi-page sites, and a shared stylesheet.',
    kind: 'Framework project',
  },
  {
    id: 'nextjs',
    shortLabel: 'Next.js',
    label: 'Next.js App Router',
    description:
      'A Next.js App Router project with one JSX page per route and a global stylesheet.',
    kind: 'Framework project',
  },
  {
    id: 'svelte',
    shortLabel: 'Svelte',
    label: 'Svelte + Vite',
    description:
      'A runnable Vite project with .svelte component pages and a shared stylesheet.',
    kind: 'Framework project',
  },
  {
    id: 'angular',
    shortLabel: 'Angular',
    label: 'Angular',
    description:
      'A runnable Angular project with standalone component pages, Angular Router for multi-page sites, and a shared stylesheet.',
    kind: 'Framework project',
  },
];

export function getExportFormat(id: ExportFormatId): ExportFormatDefinition {
  return EXPORT_FORMATS.find((format) => format.id === id) ?? EXPORT_FORMATS[0];
}

export interface ExportPageSummary {
  path: string;
  title?: string;
}

export interface ExportPage extends ExportPageSummary {
  id?: string;
  language?: string;
  headHtml?: string;
  root?: any;
}

export interface ExportFile {
  path: string;
  content: string;
}

export interface FormatExportResult {
  /** Present only for a single self-contained HTML export. */
  html?: string;
  /** Present for folder exports (including multi-page single-HTML exports). */
  files?: ExportFile[];
  pageCount: number;
}

export interface PlannedPage extends ExportPage {
  routePath: string;
  componentName: string;
  componentFile: string;
  nextFile: string;
}

/**
 * Build the files for the selected export format. Throws when the editor has
 * no pages; the dialog turns that into an inline error.
 */
export function buildFormatExport(
  format: ExportFormatId,
  editor: GjsEditor,
  pages: ExportPage[],
  fallbackTitle: string,
): FormatExportResult {
  if (!pages.length) throw new Error('There are no pages to export.');

  if (format === 'single-html') {
    if (pages.length === 1) {
      const page = pages[0];
      const result = exportSite(editor, {
        document: true,
        root: page.root,
        title: page.title || fallbackTitle,
        language: page.language || 'en',
        headHtml: page.headHtml,
        baseHref: './',
      });
      return { html: result.html, pageCount: 1 };
    }

    const bundle = exportPageBundle(editor, fallbackTitle);
    return { files: bundle.files, pageCount: bundle.pageCount };
  }

  if (format === 'html-css') {
    if (pages.length === 1) {
      const page = pages[0];
      const output = pageOutputFile(page.path);
      const result = exportSite(editor, {
        document: true,
        root: page.root,
        title: page.title || fallbackTitle,
        language: page.language || 'en',
        headHtml: page.headHtml,
        baseHref: './',
        cssMode: 'link',
        stylesheetHref: relativeStylesheetHref(output),
      });
      return {
        files: [
          { path: output, content: result.html },
          { path: 'styles.css', content: result.css },
        ],
        pageCount: 1,
      };
    }

    const bundle = exportPageBundle(editor, fallbackTitle, {
      cssMode: 'link',
      stylesheetHref: (page) => relativeStylesheetHref(pageOutputFile(page.path)),
    });
    return {
      files: [...bundle.files, { path: 'styles.css', content: bundle.css }],
      pageCount: bundle.pageCount,
    };
  }

  return buildFrameworkExport(format, editor, pages, fallbackTitle);
}

/** File paths the format will write, used by the dialog before exporting. */
export function previewExportFiles(
  format: ExportFormatId,
  pages: ExportPageSummary[],
  suggestedName: string,
): string[] {
  if (!pages.length) return [];

  if (format === 'single-html') {
    if (pages.length === 1) return [`${sanitizeExportName(suggestedName || 'index')}.html`];
    return pages.map((page) => pageOutputFile(page.path));
  }

  if (format === 'html-css') {
    return [...pages.map((page) => pageOutputFile(page.path)), 'styles.css'];
  }

  const planned = planPages(pages);
  if (format === 'react') {
    return [
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.jsx',
      ...(planned.length > 1 ? planned.map((page) => page.componentFile) : []),
      'src/App.jsx',
      'src/styles.css',
    ];
  }
  if (format === 'vue') {
    return [
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.js',
      ...(planned.length > 1 ? planned.map((page) => `src/pages/${page.componentName}.vue`) : []),
      'src/App.vue',
      ...(planned.length > 1 ? ['src/router.js'] : []),
      'src/styles.css',
    ];
  }
  if (format === 'nextjs') {
    return [
      'package.json',
      'app/layout.jsx',
      'app/globals.css',
      ...planned.map((page) => page.nextFile),
    ];
  }
  if (format === 'svelte') {
    return [
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.js',
      ...(planned.length > 1 ? planned.map((page) => `src/pages/${page.componentName}.svelte`) : []),
      'src/App.svelte',
      'src/styles.css',
    ];
  }
  return angularPreviewFiles(planned);
}

const ANGULAR_BASE_FILES = [
  'package.json',
  'angular.json',
  'tsconfig.json',
  'tsconfig.app.json',
  'src/index.html',
  'src/main.ts',
  'src/app/app.config.ts',
];

function angularPreviewFiles(pages: PlannedPage[]): string[] {
  if (pages.length === 1) {
    return [
      ...ANGULAR_BASE_FILES,
      'src/app/app.component.ts',
      'src/app/app.component.html',
      'src/styles.css',
    ];
  }
  return [
    ...ANGULAR_BASE_FILES,
    'src/app/app.routes.ts',
    'src/app/app.component.ts',
    ...pages.flatMap((page) => angularPageFiles(page)),
    'src/styles.css',
  ];
}

function angularPageFiles(page: PlannedPage): string[] {
  const base = `src/app/pages/${kebabCase(page.componentName)}.component`;
  return [`${base}.ts`, `${base}.html`];
}

function buildFrameworkExport(
  format: FrameworkFormatId,
  editor: GjsEditor,
  pages: ExportPage[],
  fallbackTitle: string,
): FormatExportResult {
  const planned = planPages(pages);
  const routePaths = new Set(planned.map((page) => page.routePath));
  const fragments = planned.map((page) => {
    const result = exportSite(editor, {
      document: false,
      root: page.root,
      linkMapper: ({ href, pageId }) => frameworkHref(href, pageId, page, planned),
    });
    return { page, fragment: result.html.trimEnd(), css: result.css };
  });
  const css = fragments[0]?.css ?? '';
  const projectName = slugify(fallbackTitle || 'Cubolt Site') || 'cubolt-site';

  if (format === 'react') {
    return {
      files: reactProject(planned, fragments, routePaths, css, projectName, fallbackTitle),
      pageCount: planned.length,
    };
  }
  if (format === 'vue') {
    return {
      files: vueProject(planned, fragments, routePaths, css, projectName, fallbackTitle),
      pageCount: planned.length,
    };
  }
  if (format === 'nextjs') {
    return {
      files: nextProject(planned, fragments, routePaths, css, projectName, fallbackTitle),
      pageCount: planned.length,
    };
  }
  if (format === 'svelte') {
    return {
      files: svelteProject(planned, fragments, css, projectName, fallbackTitle),
      pageCount: planned.length,
    };
  }
  return {
    files: angularProject(planned, fragments, routePaths, css, projectName, fallbackTitle),
    pageCount: planned.length,
  };
}

interface PageFragment {
  page: PlannedPage;
  fragment: string;
  css: string;
}

function reactProject(
  pages: PlannedPage[],
  fragments: PageFragment[],
  routePaths: Set<string>,
  css: string,
  projectName: string,
  title: string,
): ExportFile[] {
  const multi = pages.length > 1;
  const files: ExportFile[] = [];

  files.push({
    path: 'package.json',
    content: packageJson(projectName, {
      module: true,
      dependencies: {
        react: '^19.0.0',
        'react-dom': '^19.0.0',
        ...(multi ? { 'react-router-dom': '^7.0.0' } : {}),
      },
      devDependencies: {
        '@vitejs/plugin-react': '^4.3.4',
        vite: '^6.0.0',
      },
      scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
    }),
  });
  files.push({
    path: 'index.html',
    content: viteIndexHtml(pages[0]?.title || title, 'root', '/src/main.jsx', pages[0]?.language),
  });
  files.push({ path: 'vite.config.js', content: reactViteConfig() });
  files.push({
    path: 'src/main.jsx',
    content: [
      "import { StrictMode } from 'react';",
      "import { createRoot } from 'react-dom/client';",
      "import App from './App.jsx';",
      "import './styles.css';",
      '',
      "createRoot(document.getElementById('root')).render(",
      '  <StrictMode>',
      '    <App />',
      '  </StrictMode>,',
      ');',
      '',
    ].join('\n'),
  });

  if (!multi) {
    const fragment = fragments[0]?.fragment ?? '';
    const jsx = htmlToJsx(fragment, { linkMode: 'anchor', routePaths });
    files.push({
      path: 'src/App.jsx',
      content: [
        'export default function App() {',
        '  return (',
        '    <>',
        indentLines(jsx.code, '      '),
        '    </>',
        '  );',
        '}',
        '',
      ]
        .filter((line, index, all) => line !== '' || index === all.length - 1)
        .join('\n'),
    });
  } else {
    for (let index = 0; index < fragments.length; index += 1) {
      const { page, fragment } = fragments[index];
      const jsx = htmlToJsx(fragment, { linkMode: 'react-router', routePaths });
      const imports = [
        "import { useEffect } from 'react';",
        ...(jsx.usesLink ? ["import { Link } from 'react-router-dom';"] : []),
      ];
      files.push({
        path: `src/pages/${page.componentName}.jsx`,
        content: [
          ...imports,
          '',
          `export default function ${page.componentName}() {`,
          '  useEffect(() => {',
          `    document.title = ${JSON.stringify(page.title || title)};`,
          '  }, []);',
          '',
          '  return (',
          '    <>',
          indentLines(jsx.code, '      '),
          '    </>',
          '  );',
          '}',
          '',
        ].join('\n'),
      });
    }

    files.push({
      path: 'src/App.jsx',
      content: [
        "import { BrowserRouter, Route, Routes } from 'react-router-dom';",
        ...pages.map(
          (page) => `import ${page.componentName} from './pages/${page.componentName}.jsx';`,
        ),
        '',
        'export default function App() {',
        '  return (',
        '    <BrowserRouter>',
        '      <Routes>',
        ...pages.map(
          (page) =>
            `        <Route path=${JSON.stringify(page.routePath)} element={<${page.componentName} />} />`,
        ),
        '      </Routes>',
        '    </BrowserRouter>',
        '  );',
        '}',
        '',
      ].join('\n'),
    });
  }

  files.push({ path: 'src/styles.css', content: css });
  return files;
}

function vueProject(
  pages: PlannedPage[],
  fragments: PageFragment[],
  routePaths: Set<string>,
  css: string,
  projectName: string,
  title: string,
): ExportFile[] {
  const multi = pages.length > 1;
  const files: ExportFile[] = [];

  files.push({
    path: 'package.json',
    content: packageJson(projectName, {
      module: true,
      dependencies: {
        vue: '^3.5.0',
        ...(multi ? { 'vue-router': '^4.5.0' } : {}),
      },
      devDependencies: {
        '@vitejs/plugin-vue': '^5.2.1',
        vite: '^6.0.0',
      },
      scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
    }),
  });
  files.push({
    path: 'index.html',
    content: viteIndexHtml(pages[0]?.title || title, 'app', '/src/main.js', pages[0]?.language),
  });
  files.push({
    path: 'vite.config.js',
    content: [
      "import { defineConfig } from 'vite';",
      "import vue from '@vitejs/plugin-vue';",
      '',
      'export default defineConfig({',
      '  plugins: [vue()],',
      '});',
      '',
    ].join('\n'),
  });
  files.push({
    path: 'src/main.js',
    content: [
      "import { createApp } from 'vue';",
      "import App from './App.vue';",
      ...(multi ? ["import router from './router.js';"] : []),
      "import './styles.css';",
      '',
      multi
        ? "createApp(App).use(router).mount('#app');"
        : "createApp(App).mount('#app');",
      '',
    ].join('\n'),
  });

  if (!multi) {
    const fragment = fragments[0]?.fragment ?? '';
    const template = htmlToVueTemplate(fragment, new Set(), '  ');
    files.push({
      path: 'src/App.vue',
      content: ['<template>', indentLines(template.code, '  '), '</template>', ''].join('\n'),
    });
  } else {
    for (const { page, fragment } of fragments) {
      const template = htmlToVueTemplate(fragment, routePaths, '  ');
      const script = [
        '<script setup>',
        "import { onMounted } from 'vue';",
        ...(template.usesLink ? ["import { RouterLink } from 'vue-router';"] : []),
        '',
        'onMounted(() => {',
        `  document.title = ${JSON.stringify(page.title || title)};`,
        '});',
        '</script>',
        '',
      ];
      files.push({
        path: `src/pages/${page.componentName}.vue`,
        content: [
          ...script,
          '<template>',
          indentLines(template.code, '  '),
          '</template>',
          '',
        ].join('\n'),
      });
    }

    files.push({
      path: 'src/App.vue',
      content: [
        '<script setup>',
        "import { RouterView } from 'vue-router';",
        '</script>',
        '',
        '<template>',
        '  <RouterView />',
        '</template>',
        '',
      ].join('\n'),
    });
    files.push({
      path: 'src/router.js',
      content: [
        "import { createRouter, createWebHistory } from 'vue-router';",
        ...pages.map(
          (page) => `import ${page.componentName} from './pages/${page.componentName}.vue';`,
        ),
        '',
        'const router = createRouter({',
        '  history: createWebHistory(),',
        '  routes: [',
        ...pages.map(
          (page) =>
            `    { path: ${JSON.stringify(page.routePath)}, component: ${page.componentName} },`,
        ),
        '  ],',
        '});',
        '',
        'export default router;',
        '',
      ].join('\n'),
    });
  }

  files.push({ path: 'src/styles.css', content: css });
  return files;
}

function nextProject(
  pages: PlannedPage[],
  fragments: PageFragment[],
  routePaths: Set<string>,
  css: string,
  projectName: string,
  title: string,
): ExportFile[] {
  const files: ExportFile[] = [];
  files.push({
    path: 'package.json',
    content: packageJson(projectName, {
      dependencies: {
        next: '^15.0.0',
        react: '^19.0.0',
        'react-dom': '^19.0.0',
      },
      scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
    }),
  });
  const language = pages[0]?.language || 'en';
  files.push({
    path: 'app/layout.jsx',
    content: [
      "import './globals.css';",
      '',
      'export const metadata = {',
      `  title: ${JSON.stringify(title)},`,
      '};',
      '',
      'export default function RootLayout({ children }) {',
      '  return (',
      `    <html lang="${escapeAttr(language)}">`,
      '      <body>{children}</body>',
      '    </html>',
      '  );',
      '}',
      '',
    ].join('\n'),
  });
  files.push({ path: 'app/globals.css', content: css });

  for (const { page, fragment } of fragments) {
    const jsx = htmlToJsx(fragment, { linkMode: 'next-link', routePaths });
    files.push({
      path: page.nextFile,
      content: [
        ...(jsx.usesLink ? ["import Link from 'next/link';", ''] : []),
        'export const metadata = {',
        `  title: ${JSON.stringify(page.title || title)},`,
        '};',
        '',
        `export default function ${page.componentName}() {`,
        '  return (',
        '    <>',
        indentLines(jsx.code, '      '),
        '    </>',
        '  );',
        '}',
        '',
      ].join('\n'),
    });
  }

  return files;
}

function svelteProject(
  pages: PlannedPage[],
  fragments: PageFragment[],
  css: string,
  projectName: string,
  title: string,
): ExportFile[] {
  const multi = pages.length > 1;
  const files: ExportFile[] = [];

  files.push({
    path: 'package.json',
    content: packageJson(projectName, {
      module: true,
      dependencies: {
        svelte: '^5.0.0',
      },
      devDependencies: {
        '@sveltejs/vite-plugin-svelte': '^5.0.0',
        vite: '^6.0.0',
      },
      scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
    }),
  });
  files.push({
    path: 'index.html',
    content: viteIndexHtml(pages[0]?.title || title, 'app', '/src/main.js', pages[0]?.language),
  });
  files.push({
    path: 'vite.config.js',
    content: [
      "import { defineConfig } from 'vite';",
      "import { svelte } from '@sveltejs/vite-plugin-svelte';",
      '',
      'export default defineConfig({',
      '  plugins: [svelte()],',
      '});',
      '',
    ].join('\n'),
  });
  files.push({
    path: 'src/main.js',
    content: [
      "import { mount } from 'svelte';",
      "import App from './App.svelte';",
      "import './styles.css';",
      '',
      "mount(App, { target: document.getElementById('app') });",
      '',
    ].join('\n'),
  });

  if (!multi) {
    const fragment = fragments[0]?.fragment ?? '';
    const template = htmlToSvelteTemplate(fragment, '  ');
    files.push({ path: 'src/App.svelte', content: `${template.code}\n` });
  } else {
    for (const { page, fragment } of fragments) {
      const template = htmlToSvelteTemplate(fragment, '  ');
      files.push({
        path: `src/pages/${page.componentName}.svelte`,
        content: `${template.code}\n`,
      });
    }

    const imports = pages.map(
      (page) => `  import ${page.componentName} from './pages/${page.componentName}.svelte';`,
    );
    const routes = pages.map(
      (page) =>
        `  ${JSON.stringify(routeKey(page.routePath))}: ${page.componentName},`,
    );
    const first = pages[0]?.componentName ?? '';
    files.push({
      path: 'src/App.svelte',
      content: [
        '<script>',
        "  import { onMount } from 'svelte';",
        ...imports,
        '',
        '  const routes = {',
        ...routes,
        '  };',
        '',
        '  let pathname = typeof window === \'undefined\' ? \'/\' : window.location.pathname;',
        '  $: current = routes[routeKey(pathname)] ?? ' + first + ';',
        '',
        '  function routeKey(path) {',
        "    return path.replace(/\\/+$/, '') || '/';",
        '  }',
        '',
        '  onMount(() => {',
        "    const sync = () => { pathname = window.location.pathname; };",
        "    window.addEventListener('popstate', sync);",
        "    return () => window.removeEventListener('popstate', sync);",
        '  });',
        '</script>',
        '',
        '<svelte:component this={current} />',
        '',
      ].join('\n'),
    });
  }

  files.push({ path: 'src/styles.css', content: css });
  return files;
}

function angularProject(
  pages: PlannedPage[],
  fragments: PageFragment[],
  routePaths: Set<string>,
  css: string,
  projectName: string,
  title: string,
): ExportFile[] {
  const multi = pages.length > 1;
  const files: ExportFile[] = [];

  files.push({
    path: 'package.json',
    content: packageJson(projectName, {
      dependencies: {
        '@angular/common': '^19.0.0',
        '@angular/compiler': '^19.0.0',
        '@angular/core': '^19.0.0',
        '@angular/platform-browser': '^19.0.0',
        ...(multi ? { '@angular/router': '^19.0.0' } : {}),
        rxjs: '^7.8.0',
        tslib: '^2.3.0',
        'zone.js': '~0.15.0',
      },
      devDependencies: {
        '@angular/build': '^19.0.0',
        '@angular/cli': '^19.0.0',
        '@angular/compiler-cli': '^19.0.0',
        typescript: '~5.7.0',
      },
      scripts: { dev: 'ng serve', start: 'ng serve', build: 'ng build' },
    }),
  });
  files.push({
    path: 'angular.json',
    content: `${JSON.stringify(
      {
        $schema: './node_modules/@angular/cli/lib/config/schema.json',
        version: 1,
        newProjectRoot: 'projects',
        projects: {
          app: {
            projectType: 'application',
            root: '',
            sourceRoot: 'src',
            prefix: 'app',
            architect: {
              build: {
                builder: '@angular/build:application',
                options: {
                  outputPath: 'dist/app',
                  index: 'src/index.html',
                  browser: 'src/main.ts',
                  polyfills: ['zone.js'],
                  tsConfig: 'tsconfig.app.json',
                  styles: ['src/styles.css'],
                  assets: [],
                },
                configurations: {
                  production: { budgets: [] },
                },
                defaultConfiguration: 'production',
              },
              serve: {
                builder: '@angular/build:dev-server',
                configurations: {
                  production: { buildTarget: 'app:build:production' },
                },
                defaultConfiguration: 'development',
              },
            },
          },
        },
        cli: { analytics: false },
      },
      null,
      2,
    )}\n`,
  });
  files.push({
    path: 'tsconfig.json',
    content: `${JSON.stringify(
      {
        compileOnSave: false,
        compilerOptions: {
          outDir: './dist/out-tsc',
          strict: true,
          noImplicitOverride: true,
          noPropertyAccessFromIndexSignature: true,
          noImplicitReturns: true,
          noFallthroughCasesInSwitch: true,
          skipLibCheck: true,
          isolatedModules: true,
          esModuleInterop: true,
          experimentalDecorators: true,
          importHelpers: true,
          target: 'ES2022',
          module: 'preserve',
          moduleResolution: 'bundler',
          lib: ['ES2022', 'dom'],
        },
        angularCompilerOptions: {
          enableI18nLegacyMessageIdFormat: false,
          strictInjectionParameters: true,
          strictInputAccessModifiers: true,
          strictTemplates: true,
        },
      },
      null,
      2,
    )}\n`,
  });
  files.push({
    path: 'tsconfig.app.json',
    content: `${JSON.stringify(
      {
        extends: './tsconfig.json',
        compilerOptions: {
          outDir: './out-tsc/app',
          types: [],
        },
        files: ['src/main.ts'],
        include: ['src/**/*.d.ts'],
      },
      null,
      2,
    )}\n`,
  });
  files.push({
    path: 'src/index.html',
    content: [
      '<!doctype html>',
      `<html lang="${escapeAttr(pages[0]?.language || 'en')}">`,
      '  <head>',
      '    <meta charset="utf-8">',
      '    <title>' + escapeHtml(pages[0]?.title || title) + '</title>',
      '    <base href="/">',
      '    <meta name="viewport" content="width=device-width, initial-scale=1">',
      '  </head>',
      '  <body>',
      '    <app-root></app-root>',
      '  </body>',
      '</html>',
      '',
    ].join('\n'),
  });
  files.push({
    path: 'src/main.ts',
    content: [
      "import { bootstrapApplication } from '@angular/platform-browser';",
      "import { appConfig } from './app/app.config';",
      "import { AppComponent } from './app/app.component';",
      '',
      'bootstrapApplication(AppComponent, appConfig).catch((error) => console.error(error));',
      '',
    ].join('\n'),
  });
  files.push({
    path: 'src/app/app.config.ts',
    content: multi
      ? [
          "import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';",
          "import { provideRouter } from '@angular/router';",
          "import { routes } from './app.routes';",
          '',
          'export const appConfig: ApplicationConfig = {',
          '  providers: [',
          '    provideZoneChangeDetection({ eventCoalescing: true }),',
          '    provideRouter(routes),',
          '  ],',
          '};',
          '',
        ].join('\n')
      : [
          "import { ApplicationConfig } from '@angular/core';",
          '',
          'export const appConfig: ApplicationConfig = {',
          '  providers: [],',
          '};',
          '',
        ].join('\n'),
  });

  if (!multi) {
    const fragment = fragments[0]?.fragment ?? '';
    const template = htmlToAngularTemplate(fragment, { indent: '  ' });
    files.push({
      path: 'src/app/app.component.ts',
      content: [
        "import { Component } from '@angular/core';",
        '',
        '@Component({',
        "  selector: 'app-root',",
        '  standalone: true,',
        "  templateUrl: './app.component.html',",
        '})',
        'export class AppComponent {}',
        '',
      ].join('\n'),
    });
    files.push({ path: 'src/app/app.component.html', content: `${template.code}\n` });
  } else {
    files.push({
      path: 'src/app/app.routes.ts',
      content: [
        "import { Routes } from '@angular/router';",
        ...pages.map((page) => {
          const base = kebabCase(page.componentName);
          return `import { ${page.componentName} } from './pages/${base}.component';`;
        }),
        '',
        'export const routes: Routes = [',
        ...pages.map(
          (page) =>
            `  { path: ${JSON.stringify(angularRoutePath(page.routePath))}, component: ${page.componentName} },`,
        ),
        "  { path: '**', redirectTo: '' },",
        '];',
        '',
      ].join('\n'),
    });
    files.push({
      path: 'src/app/app.component.ts',
      content: [
        "import { Component } from '@angular/core';",
        "import { RouterOutlet } from '@angular/router';",
        '',
        '@Component({',
        "  selector: 'app-root',",
        '  standalone: true,',
        '  imports: [RouterOutlet],',
        "  template: '<router-outlet />',",
        '})',
        'export class AppComponent {}',
        '',
      ].join('\n'),
    });

    for (const { page, fragment } of fragments) {
      const template = htmlToAngularTemplate(fragment, {
        linkMode: 'angular-router',
        routePaths,
        indent: '  ',
      });
      const base = kebabCase(page.componentName);
      files.push({
        path: `src/app/pages/${base}.component.ts`,
        content: [
          "import { Component } from '@angular/core';",
          ...(template.usesLink ? ["import { RouterLink } from '@angular/router';"] : []),
          '',
          '@Component({',
          `  selector: 'app-${base}',`,
          '  standalone: true,',
          ...(template.usesLink ? ['  imports: [RouterLink],'] : []),
          `  templateUrl: './${base}.component.html',`,
          '})',
          `export class ${page.componentName} {}`,
          '',
        ].join('\n'),
      });
      files.push({
        path: `src/app/pages/${base}.component.html`,
        content: `${template.code}\n`,
      });
    }
  }

  files.push({ path: 'src/styles.css', content: css });
  return files;
}

/** Component/template file a page is written to for a framework format. */
export function frameworkPageFile(
  format: FrameworkFormatId,
  page: PlannedPage,
  multi: boolean,
): string {
  if (format === 'react') return multi ? page.componentFile : 'src/App.jsx';
  if (format === 'vue') {
    return multi ? `src/pages/${page.componentName}.vue` : 'src/App.vue';
  }
  if (format === 'nextjs') return page.nextFile;
  if (format === 'svelte') {
    return multi ? `src/pages/${page.componentName}.svelte` : 'src/App.svelte';
  }
  return multi
    ? `src/app/pages/${kebabCase(page.componentName)}.component.html`
    : 'src/app/app.component.html';
}

/** Shared stylesheet path a framework project uses. */
export function frameworkStyleFile(format: FrameworkFormatId): string {
  return format === 'nextjs' ? 'app/globals.css' : 'src/styles.css';
}

function routeKey(routePath: string): string {
  const trimmed = routePath.replace(/\/+$/, '');
  return trimmed || '/';
}

function angularRoutePath(routePath: string): string {
  return routePath.replace(/^\/+|\/+$/g, '');
}

export function kebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .toLowerCase()
    .replace(/^-+|-+$/g, '');
}

/**
 * Collect editor pages in the shape the export pipeline expects. Shared by the
 * export dialog path and live framework source generation.
 */
export function exportPagesForEditor(
  editor: GjsEditor,
  fallbackTitle: string,
  source?: { language?: string; headHtml?: string },
): ExportPage[] {
  const entries = readPageEntries(editor);
  if (entries.length > 1) {
    return entries.map((entry) => ({
      id: entry.id,
      path: entry.path,
      title: entry.title || entry.name || fallbackTitle,
      language: entry.source?.language || 'en',
      headHtml: entry.source?.headHtml,
      root: entry.root,
    }));
  }
  return [
    {
      id: entries[0]?.id,
      path: entries[0]?.path ?? '/',
      title: fallbackTitle,
      language: source?.language || 'en',
      headHtml: source?.headHtml,
    },
  ];
}

export function planPages(pages: ExportPage[]): PlannedPage[] {
  const used = new Map<string, number>();
  return pages.map((page, index) => {
    const routePath = routePathFor(page.path);
    const baseName = componentNameFor(routePath, index);
    const count = (used.get(baseName) ?? 0) + 1;
    used.set(baseName, count);
    const componentName = count === 1 ? baseName : `${baseName}${count}`;
    const componentFile = `src/pages/${componentName}.jsx`;
    return {
      ...page,
      routePath,
      componentName,
      componentFile,
      nextFile: nextPageFile(routePath, index),
    };
  });
}

function routePathFor(pagePath: string): string {
  const normalized = normalizePagePath(pagePath);
  let clean = normalized.replace(/index\.html?$/i, '').replace(/\.html?$/i, '');
  if (!clean || clean === '/') return '/';
  if (!clean.startsWith('/')) clean = `/${clean}`;
  return clean.endsWith('/') ? clean : `${clean}/`;
}

function componentNameFor(routePath: string, index: number): string {
  const parts = routePath
    .split('/')
    .filter(Boolean)
    .map((part) => part.replace(/[^a-zA-Z0-9]+/g, ' ').trim())
    .filter(Boolean);
  const words = parts.length
    ? parts.flatMap((part) => part.split(/\s+/)).map(capitalize)
    : ['Home'];
  let name = words.join('');
  if (/^[0-9]/.test(name)) name = `Page${name}`;
  if (!name.endsWith('Page')) name = `${name}Page`;
  return name || `Page${index + 1}`;
}

function capitalize(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

function nextPageFile(routePath: string, index: number): string {
  const segments = routePath
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/[^a-zA-Z0-9._-]/g, '-'));
  if (!segments.length) return 'app/page.jsx';
  if (segments.some((segment) => !segment)) return `app/page-${index + 1}.jsx`;
  return `app/${segments.join('/')}/page.jsx`;
}

function frameworkHref(
  href: string,
  marker: string | undefined,
  from: PlannedPage,
  pages: PlannedPage[],
): string | undefined {
  if (!href) return undefined;
  const target =
    (marker && pages.find((page) => page.id === marker)) ||
    resolveTarget(href, from.path, pages);
  if (!target) return undefined;
  return `${target.routePath}${suffixOf(href)}`;
}

function resolveTarget<T extends ExportPage>(href: string, fromPath: string, pages: T[]): T | undefined {
  const path = internalHrefPath(href, fromPath);
  if (path === null) return undefined;
  const target = canonicalPath(path);
  return pages.find((page) => {
    if (canonicalPath(page.path) === target) return true;
    return canonicalPath(`/${pageOutputFile(page.path)}`) === target;
  });
}

function relativeStylesheetHref(pageFile: string): string {
  const depth = pageFile.split('/').length - 1;
  return depth ? `${'../'.repeat(depth)}styles.css` : 'styles.css';
}

function sanitizeExportName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '');
  return cleaned || 'Untitled';
}

function packageJson(
  name: string,
  options: {
    module?: boolean;
    dependencies: Record<string, string>;
    devDependencies?: Record<string, string>;
    scripts: Record<string, string>;
  },
): string {
  const payload: Record<string, unknown> = {
    name,
    private: true,
    version: '0.0.0',
    ...(options.module ? { type: 'module' } : {}),
    scripts: options.scripts,
    dependencies: options.dependencies,
    ...(options.devDependencies ? { devDependencies: options.devDependencies } : {}),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

function viteIndexHtml(title: string, mountId: string, script: string, language = 'en'): string {
  return [
    '<!doctype html>',
    `<html lang="${escapeAttr(language || 'en')}">`,
    '  <head>',
    '    <meta charset="UTF-8">',
    '    <meta name="viewport" content="width=device-width, initial-scale=1">',
    `    <title>${escapeHtml(title)}</title>`,
    '  </head>',
    '  <body>',
    `    <div id="${mountId}"></div>`,
    `    <script type="module" src="${script}"></script>`,
    '  </body>',
    '</html>',
    '',
  ].join('\n');
}

function reactViteConfig(): string {
  return [
    "import { defineConfig } from 'vite';",
    "import react from '@vitejs/plugin-react';",
    '',
    'export default defineConfig({',
    '  plugins: [react()],',
    '});',
    '',
  ].join('\n');
}

function indentLines(code: string, prefix: string): string {
  return code
    .split('\n')
    .map((line) => (line ? prefix + line : line))
    .join('\n');
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/"/g, '&quot;');
}

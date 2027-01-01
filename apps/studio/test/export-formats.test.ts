import { describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';
import { buildFormatExport, previewExportFiles } from '../src/editor/export-formats';
import type { ExportFormatId, ExportPage } from '../src/editor/export-formats';
import {
  frameworkTemplateToHtml,
  htmlToJsx,
  htmlToVueTemplate,
} from '../src/editor/export-convert';

function makeSinglePageEditor() {
  return grapesjs.init({
    headless: true,
    storageManager: false,
    avoidInlineStyle: true,
    components:
      '<section class="hero"><h1 class="title">Hello &amp; welcome</h1>' +
      '<p class="lead">Body <strong>text</strong></p>' +
      '<img class="pic" src="a.png" alt="">' +
      '<a class="external" href="https://example.com/">Elsewhere</a>' +
      '<a class="home" href="/">Home</a></section>',
    style: '.hero { padding: 48px; } .title { color: #123456; }',
  });
}

function makeMultiPageEditor() {
  const editor = grapesjs.init({
    headless: true,
    storageManager: false,
    avoidInlineStyle: true,
    components:
      '<h1 class="home">Home</h1><a href="/about/" data-cubolt-page="about">About</a>' +
      '<a href="/about/?ref=nav#team">About team</a>' +
      '<a href="https://example.com/about/">Elsewhere</a>',
    style: '.home { color: #123456; }',
  });

  const first = editor.Pages.getAll()[0];
  first.set('cubolt', { name: 'Home', path: '/', title: 'Home page' });

  editor.Pages.add({
    name: 'About',
    component:
      '<h1>About</h1><a href="/" data-cubolt-page="' +
      first.getId() +
      '">Home</a><a href="/contact.html">Contact</a>',
    cubolt: { name: 'About', path: '/about/', title: 'About us' },
  });

  editor.Pages.add({
    name: 'Contact',
    component: '<h1>Contact</h1><a href="/about/">About</a>',
    cubolt: { name: 'Contact', path: '/contact.html', title: 'Contact us' },
  });

  return editor;
}

function exportPages(editor: ReturnType<typeof grapesjs.init>): ExportPage[] {
  return editor.Pages.getAll().map((page) => {
    const meta = page.get('cubolt') as { path: string; title?: string; name?: string };
    return {
      id: page.getId(),
      path: meta.path,
      title: meta.title || meta.name || '',
      root: page.getMainComponent(),
    };
  });
}

function fileMap(files: Array<{ path: string; content: string }>): Map<string, string> {
  return new Map(files.map((file) => [file.path, file.content]));
}

describe('htmlToJsx', () => {
  it('converts class, void tags, inline styles, booleans, and text braces', () => {
    const result = htmlToJsx(
      '<label class="field" for="name">Name {x}</label>' +
        '<input id="name" class="input" disabled style="background-color: #fff; --gap: 4px">' +
        '<img src="a.png" alt="A">',
      { linkMode: 'anchor' },
    );

    expect(result.code).toContain('<label className="field" htmlFor="name">Name &#123;x&#125;</label>');
    expect(result.code).toContain(
      'style={{ backgroundColor: "#fff", "--gap": "4px" }}',
    );
    expect(result.code).toContain('disabled');
    expect(result.code).toContain('<img src="a.png" alt="A" />');
  });

  it('rewrites internal anchors to router links and leaves external anchors alone', () => {
    const routes = new Set(['/', '/about/']);
    const jsx = htmlToJsx(
      '<a class="nav" href="/about/?ref=nav#team">About</a><a href="https://example.com/">Out</a>',
      { linkMode: 'react-router', routePaths: routes },
    );

    expect(jsx.usesLink).toBe(true);
    expect(jsx.code).toContain('<Link className="nav" to="/about/?ref=nav#team">About</Link>');
    expect(jsx.code).toContain('<a href="https://example.com/">Out</a>');

    const next = htmlToJsx('<a href="/">Home</a>', {
      linkMode: 'next-link',
      routePaths: new Set(['/']),
    });
    expect(next.code).toContain('<Link href="/">Home</Link>');
  });
});

describe('htmlToVueTemplate', () => {
  it('rewrites internal anchors to RouterLink', () => {
    const result = htmlToVueTemplate(
      '<a class="nav" href="/about/">About</a><a href="https://example.com/">Out</a>',
      new Set(['/', '/about/']),
    );

    expect(result.usesLink).toBe(true);
    expect(result.code).toContain('<RouterLink class="nav" to="/about/">About</RouterLink>');
    expect(result.code).toContain('<a href="https://example.com/">Out</a>');
  });
});

describe('buildFormatExport', () => {
  it('keeps single HTML inline and one-file', () => {
    const editor = makeSinglePageEditor();
    const pages: ExportPage[] = [{ path: '/', title: 'Single' }];
    const built = buildFormatExport('single-html', editor, pages, 'Single');
    editor.destroy();

    expect(built.html).toContain('<style>');
    expect(built.html).not.toContain('rel="stylesheet"');
    expect(built.files).toBeUndefined();
  });

  it('writes HTML and a linked stylesheet for a single page', () => {
    const editor = makeSinglePageEditor();
    const pages: ExportPage[] = [{ path: '/', title: 'Single' }];
    const built = buildFormatExport('html-css', editor, pages, 'Single');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual(['index.html', 'styles.css']);
    expect(files.get('index.html')).toContain('<link rel="stylesheet" href="styles.css">');
    expect(files.get('index.html')).not.toContain('<style>');
    expect(files.get('styles.css')).toContain('.hero {');
  });

  it('links a shared stylesheet from nested multi-page exports', () => {
    const editor = makeMultiPageEditor();
    const pages = exportPages(editor);
    const built = buildFormatExport('html-css', editor, pages, 'Fallback');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'index.html',
      'about/index.html',
      'contact.html',
      'styles.css',
    ]);
    expect(files.get('index.html')).toContain('<link rel="stylesheet" href="styles.css">');
    expect(files.get('about/index.html')).toContain('<link rel="stylesheet" href="../styles.css">');
    expect(files.get('contact.html')).toContain('<link rel="stylesheet" href="styles.css">');
    expect(files.get('about/index.html')).toContain('href="../contact.html"');
    expect(files.get('about/index.html')).not.toContain('data-cubolt-page');
  });

  it('builds a runnable React project with router pages for multi-page sites', () => {
    const editor = makeMultiPageEditor();
    const pages = exportPages(editor);
    const built = buildFormatExport('react', editor, pages, 'Fallback');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.jsx',
      'src/pages/HomePage.jsx',
      'src/pages/AboutPage.jsx',
      'src/pages/ContactPage.jsx',
      'src/App.jsx',
      'src/styles.css',
    ]);
    expect(JSON.parse(files.get('package.json')!)).toMatchObject({
      type: 'module',
      dependencies: { react: expect.any(String), 'react-router-dom': expect.any(String) },
    });
    expect(files.get('src/App.jsx')).toContain('import { BrowserRouter, Route, Routes }');
    expect(files.get('src/App.jsx')).toContain('<Route path="/about/" element={<AboutPage />} />');
    expect(files.get('src/pages/HomePage.jsx')).toContain("import { Link } from 'react-router-dom';");
    expect(files.get('src/pages/HomePage.jsx')).toContain('<Link to="/about/?ref=nav#team">');
    expect(files.get('src/pages/HomePage.jsx')).toContain('document.title = "Home page";');
    expect(files.get('src/pages/HomePage.jsx')).toContain('<h1 className="home">Home</h1>');
    expect(files.get('src/styles.css')).toContain('.home {');
  });

  it('builds a single-page React project without router dependencies', () => {
    const editor = makeSinglePageEditor();
    const pages: ExportPage[] = [{ path: '/', title: 'Single' }];
    const built = buildFormatExport('react', editor, pages, 'Single');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.jsx',
      'src/App.jsx',
      'src/styles.css',
    ]);
    expect(JSON.parse(files.get('package.json')!).dependencies).not.toHaveProperty(
      'react-router-dom',
    );
    expect(files.get('src/App.jsx')).toContain('<img className="pic" alt="" src="a.png" />');
    expect(files.get('src/App.jsx')).toContain('className="hero"');
  });

  it('builds Vue single-file components and routes', () => {
    const editor = makeMultiPageEditor();
    const pages = exportPages(editor);
    const built = buildFormatExport('vue', editor, pages, 'Fallback');
    const files = fileMap(built.files!);
    editor.destroy();

    expect(files.has('src/pages/HomePage.vue')).toBe(true);
    expect(files.get('src/pages/HomePage.vue')).toContain(
      "import { RouterLink } from 'vue-router';",
    );
    expect(files.get('src/pages/HomePage.vue')).toContain(
      '<RouterLink to="/about/?ref=nav#team">',
    );
    expect(files.get('src/router.js')).toContain('path: "/about/", component: AboutPage');
    expect(files.get('src/main.js')).toContain("createApp(App).use(router).mount('#app');");
    expect(files.get('src/App.vue')).toContain('<RouterView />');
  });

  it('builds a Next.js App Router project with route folders', () => {
    const editor = makeMultiPageEditor();
    const pages = exportPages(editor);
    const built = buildFormatExport('nextjs', editor, pages, 'Fallback');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'package.json',
      'app/layout.jsx',
      'app/globals.css',
      'app/page.jsx',
      'app/about/page.jsx',
      'app/contact/page.jsx',
    ]);
    expect(files.get('app/page.jsx')).toContain("import Link from 'next/link';");
    expect(files.get('app/page.jsx')).toContain('<Link href="/about/?ref=nav#team">');
    expect(files.get('app/about/page.jsx')).toContain('export const metadata = {');
    expect(files.get('app/layout.jsx')).toContain("import './globals.css';");
    expect(files.get('app/globals.css')).toContain('.home {');
  });

  it('builds Svelte single-file components and a path router', () => {
    const editor = makeMultiPageEditor();
    const pages = exportPages(editor);
    const built = buildFormatExport('svelte', editor, pages, 'Fallback');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.js',
      'src/pages/HomePage.svelte',
      'src/pages/AboutPage.svelte',
      'src/pages/ContactPage.svelte',
      'src/App.svelte',
      'src/styles.css',
    ]);
    expect(JSON.parse(files.get('package.json')!).dependencies).toMatchObject({
      svelte: expect.any(String),
    });
    expect(files.get('src/main.js')).toContain("import { mount } from 'svelte';");
    expect(files.get('src/pages/HomePage.svelte')).toContain('<h1 class="home">Home</h1>');
    expect(files.get('src/pages/HomePage.svelte')).toContain('<a href="/about/?ref=nav#team">');
    expect(files.get('src/App.svelte')).toContain('"/about": AboutPage,');
    expect(files.get('src/App.svelte')).toContain('<svelte:component this={current} />');
    expect(files.get('src/styles.css')).toContain('.home {');
  });

  it('builds a single-page Svelte project without a router', () => {
    const editor = makeSinglePageEditor();
    const pages: ExportPage[] = [{ path: '/', title: 'Single' }];
    const built = buildFormatExport('svelte', editor, pages, 'Single');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.js',
      'src/App.svelte',
      'src/styles.css',
    ]);
    expect(files.get('src/App.svelte')).toContain('<img class="pic" alt="" src="a.png">');
    expect(files.get('src/App.svelte')).toContain('<section class="hero">');
    expect(files.get('src/App.svelte')).not.toContain('routeKey');
  });

  it('builds Angular standalone components with routes for multi-page sites', () => {
    const editor = makeMultiPageEditor();
    const pages = exportPages(editor);
    const built = buildFormatExport('angular', editor, pages, 'Fallback');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'package.json',
      'angular.json',
      'tsconfig.json',
      'tsconfig.app.json',
      'src/index.html',
      'src/main.ts',
      'src/app/app.config.ts',
      'src/app/app.routes.ts',
      'src/app/app.component.ts',
      'src/app/pages/home-page.component.ts',
      'src/app/pages/home-page.component.html',
      'src/app/pages/about-page.component.ts',
      'src/app/pages/about-page.component.html',
      'src/app/pages/contact-page.component.ts',
      'src/app/pages/contact-page.component.html',
      'src/styles.css',
    ]);
    expect(JSON.parse(files.get('package.json')!).dependencies).toMatchObject({
      '@angular/core': expect.any(String),
      '@angular/router': expect.any(String),
    });
    expect(files.get('src/app/app.config.ts')).toContain('provideRouter(routes)');
    expect(files.get('src/app/app.routes.ts')).toContain(
      "import { AboutPage } from './pages/about-page.component';",
    );
    expect(files.get('src/app/app.routes.ts')).toContain(
      '{ path: "about", component: AboutPage },',
    );
    expect(files.get('src/app/pages/home-page.component.ts')).toContain(
      "import { RouterLink } from '@angular/router';",
    );
    expect(files.get('src/app/pages/home-page.component.ts')).toContain('imports: [RouterLink],');
    expect(files.get('src/app/pages/home-page.component.html')).toContain(
      '<a routerLink="/about/?ref=nav#team">',
    );
    expect(files.get('src/styles.css')).toContain('.home {');
  });

  it('builds a single-page Angular project without the router', () => {
    const editor = makeSinglePageEditor();
    const pages: ExportPage[] = [{ path: '/', title: 'Single' }];
    const built = buildFormatExport('angular', editor, pages, 'Single');
    const files = fileMap(built.files!);
    editor.destroy();

    expect([...files.keys()]).toEqual([
      'package.json',
      'angular.json',
      'tsconfig.json',
      'tsconfig.app.json',
      'src/index.html',
      'src/main.ts',
      'src/app/app.config.ts',
      'src/app/app.component.ts',
      'src/app/app.component.html',
      'src/styles.css',
    ]);
    expect(JSON.parse(files.get('package.json')!).dependencies).not.toHaveProperty(
      '@angular/router',
    );
    expect(files.get('src/app/app.component.html')).toContain(
      '<img class="pic" alt="" src="a.png">',
    );
    expect(files.get('src/app/app.component.html')).toContain('<section class="hero">');
    expect(files.get('src/app/app.config.ts')).not.toContain('provideRouter');
  });

  it('previews the exact files every format writes', () => {
    const editor = makeMultiPageEditor();
    const pages = exportPages(editor);
    const formats: ExportFormatId[] = [
      'single-html',
      'html-css',
      'react',
      'vue',
      'nextjs',
      'svelte',
      'angular',
    ];

    for (const format of formats) {
      const built = buildFormatExport(format, editor, pages, 'Fallback');
      const actual = built.files?.map((file) => file.path) ?? ['index.html'];
      const preview = previewExportFiles(
        format,
        pages.map(({ path, title }) => ({ path, title })),
        'Fallback',
      );
      if (format === 'single-html') {
        expect(actual).toEqual(['index.html', 'about/index.html', 'contact.html']);
        expect(preview).toEqual(['index.html', 'about/index.html', 'contact.html']);
      } else {
        expect(preview).toEqual(actual);
      }
    }

    editor.destroy();
  });
});

describe('framework templates back to canvas HTML', () => {
  it('converts JSX, Vue, Svelte and Angular markup', () => {
    const jsx = frameworkTemplateToHtml(
      'jsx',
      `export default function App() {
  return (
    <>
      <section className="hero"><h1 className="title">Hello</h1><img src="a.png" /></section>
    </>
  );
}
`,
    );
    expect(jsx).toContain('<h1 class="title">Hello</h1>');
    expect(jsx).toContain('<img src="a.png">');
    expect(jsx).not.toContain('className');

    const vue = frameworkTemplateToHtml(
      'vue',
      `<template>
  <section class="hero"><RouterLink to="/about/">About</RouterLink></section>
</template>
`,
    );
    expect(vue).toContain('<a href="/about/">About</a>');

    const svelte = frameworkTemplateToHtml(
      'svelte',
      `<script>let count = 0;</script>
<section class="hero"><h1>Hello</h1></section>
<style>.hero { color: red; }</style>
`,
    );
    expect(svelte).toContain('<h1>Hello</h1>');
    expect(svelte).not.toContain('<script>');

    const angular = frameworkTemplateToHtml(
      'angular',
      '<section class="hero"><a routerLink="/about/">About</a></section>',
    );
    expect(angular).toContain('<a href="/about/">About</a>');
  });

  it('returns null for dynamic template syntax', () => {
    expect(frameworkTemplateToHtml('jsx', 'export default () => <h1>{title}</h1>;')).toBeNull();
    expect(frameworkTemplateToHtml('vue', '<template><h1>{{ title }}</h1></template>')).toBeNull();
    expect(
      frameworkTemplateToHtml('svelte', '<h1>{#if open}Open{/if}</h1>'),
    ).toBeNull();
    expect(frameworkTemplateToHtml('angular', '<h1>{{ title }}</h1>')).toBeNull();
  });
});

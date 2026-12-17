import { describe, expect, it } from 'vitest';
import {
  mergeCss,
  pageNameFromFile,
  pagePathFromFile,
  parsePageDocument,
} from '../src/pages/page-import';

const DOCUMENT = `<!doctype html>
<html lang="fr">
  <head>
    <title>About us</title>
    <meta name="description" content="Who we are">
    <base href="/base/">
    <style>.old { color: red; }</style>
    <script>window.secret = true;</script>
  </head>
  <body class="about">
    <main><h1>About</h1></main>
  </body>
</html>`;

describe('parsePageDocument', () => {
  it('keeps the body and unmanaged head metadata', () => {
    const page = parsePageDocument(DOCUMENT, { path: '/about/' });
    expect(page.title).toBe('About us');
    expect(page.name).toBe('About us');
    expect(page.bodyHtml).toContain('<main><h1>About</h1></main>');
    expect(page.bodyHtml).not.toContain('<head>');
    expect(page.source.language).toBe('fr');
    expect(page.source.baseHref).toBe('/base/');
    expect(page.source.headHtml).toContain('name="description"');
    expect(page.source.headHtml).not.toContain('<title>');
    expect(page.source.headHtml).not.toContain('<style>');
    expect(page.source.headHtml).not.toContain('<script>');
  });

  it('falls back to the path for a title', () => {
    const page = parsePageDocument('<body><p>Hi</p></body>', { path: '/blog/hello-world/' });
    expect(page.title).toBe('Hello World');
    expect(page.source.language).toBe('en');
  });
});

describe('folder paths', () => {
  it('mirrors a static folder structure', () => {
    expect(pagePathFromFile('index.html')).toBe('/');
    expect(pagePathFromFile('about.html')).toBe('/about.html');
    expect(pagePathFromFile('blog/index.html')).toBe('/blog/');
    expect(pagePathFromFile('docs\\intro.htm')).toBe('/docs/intro.htm');
  });

  it('derives readable page names', () => {
    expect(pageNameFromFile('index.html')).toBe('Home');
    expect(pageNameFromFile('about.html')).toBe('About');
    expect(pageNameFromFile('blog/index.html')).toBe('Blog');
    expect(pageNameFromFile('case_studies/our-work.html')).toBe('Our Work');
  });
});

describe('mergeCss', () => {
  it('adds new top-level blocks and skips duplicates', () => {
    const existing = `.a { color: red; }

@media (max-width: 600px) {
  .a { color: blue; }
}`;
    const incoming = `.a{color:red}
.b { margin: 0; }
@media (max-width: 600px) { .a { color: blue; } }`;

    const merged = mergeCss(existing, incoming);
    expect(merged).toContain('.b');
    expect(merged.match(/\.a\s*\{\s*color:\s*red/g)).toHaveLength(1);
    expect(merged.match(/@media/g)).toHaveLength(1);
  });

  it('keeps statement rules such as @import and @font-face', () => {
    const merged = mergeCss('', '@import url("a.css");\n@font-face { font-family: X; src: url(x.woff2); }');
    expect(merged).toContain('@import');
    expect(merged).toContain('@font-face');
  });
});

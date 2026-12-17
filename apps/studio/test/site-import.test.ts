import { describe, expect, it } from 'vitest';
import { fileBaseName, readSiteDocument, resolveFrom } from '../src/editor/site-import';

const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>Dashboard</title>
    <link rel="stylesheet" href="styles/main.css">
    <link rel="stylesheet" href="https://fonts.example/font.css">
    <style>:root { --brand: red; }</style>
    <script>document.documentElement.dataset.theme = 'dark';</script>
  </head>
  <body class="shell">
    <div class="card">Hello</div>
  </body>
</html>`;

const files: Record<string, string> = {
  'D:\\site\\styles\\main.css': ':root[data-theme="light"] { --brand: red; }\n.card { background: var(--brand); }',
  'D:\\site\\styles\\plain.css': '.card { background: red; }',
};

const read = async (filePath: string) => {
  const content = files[filePath];
  if (content === undefined) throw new Error(`missing ${filePath}`);
  return { content, kind: 'text' };
};

describe('readSiteDocument', () => {
  it('inlines local stylesheets and keeps remote ones', async () => {
    const site = await readSiteDocument('D:\\site\\index.html', PAGE, read);

    expect(site.css).toContain('--brand: red');
    expect(site.css).toContain('.card { background: var(--brand); }');
    expect(site.stylesheets).toEqual(['D:\\site\\styles\\main.css']);
    expect(site.missing).toEqual([]);
    expect(site.name).toBe('index');

    expect(site.html).toContain('https://fonts.example/font.css');
    expect(site.html).not.toContain('styles/main.css');
    expect(site.html).not.toContain('<script');
    expect(site.html).not.toContain('<style');
  });

  it('sets a theme when the stylesheet is token driven', async () => {
    const site = await readSiteDocument('D:\\site\\index.html', PAGE, read);

    expect(site.html).toContain('data-theme="light"');
  });

  it('reports local stylesheets it cannot read', async () => {
    const html = '<html><head><link rel="stylesheet" href="missing.css"></head><body></body></html>';
    const site = await readSiteDocument('D:\\site\\index.html', html, read);

    expect(site.missing).toEqual(['D:\\site\\missing.css']);
    expect(site.html).not.toContain('missing.css');
  });

  it('keeps protocol-relative stylesheets on the network', async () => {
    const html =
      '<html><head><link rel="stylesheet" href="//cdn.example/reset.css"></head><body></body></html>';
    const site = await readSiteDocument('D:\\site\\index.html', html, read);

    expect(site.missing).toEqual([]);
    expect(site.html).toContain('//cdn.example/reset.css');
  });

  it('does not invent a theme when none is used', async () => {
    const html = '<html><head><link rel="stylesheet" href="styles/plain.css"></head><body></body></html>';
    const site = await readSiteDocument('D:\\site\\index.html', html, read);

    expect(site.html).not.toContain('data-theme');
  });
});

describe('paths', () => {
  it('resolves relative stylesheet paths against the page', () => {
    expect(resolveFrom('D:\\site\\pages\\index.html', '../styles/main.css')).toBe(
      'D:\\site\\styles\\main.css',
    );
    expect(resolveFrom('/site/index.html', 'css/main.css')).toBe('/site/css/main.css');
    expect(resolveFrom('index.html', 'css/main.css')).toBe('css/main.css');
  });

  it('uses the file name without an extension', () => {
    expect(fileBaseName('D:\\site\\index.html')).toBe('index');
    expect(fileBaseName('/site/about.html')).toBe('about');
  });
});

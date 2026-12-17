import { describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';
import { exportPageBundle } from '../src/editor/export-pages';

function makeEditor() {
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

describe('exportPageBundle', () => {
  it('writes one file per page at its bundle path', () => {
    const editor = makeEditor();
    const bundle = exportPageBundle(editor as never, 'Fallback');
    editor.destroy();

    expect(bundle.pageCount).toBe(3);
    expect(bundle.files.map((file) => file.path)).toEqual([
      'index.html',
      'about/index.html',
      'contact.html',
    ]);
  });

  it('rewrites internal links to bundle-relative URLs and drops the marker', () => {
    const editor = makeEditor();
    const bundle = exportPageBundle(editor as never, 'Fallback');
    editor.destroy();

    const home = bundle.files.find((file) => file.path === 'index.html')!;
    const about = bundle.files.find((file) => file.path === 'about/index.html')!;
    const contact = bundle.files.find((file) => file.path === 'contact.html')!;

    expect(home.content).toContain('href="about/"');
    expect(home.content).toContain('href="about/?ref=nav#team"');
    expect(home.content).toContain('href="https://example.com/about/"');
    expect(about.content).toContain('href="../"');
    expect(about.content).toContain('href="../contact.html"');
    expect(contact.content).toContain('href="about/"');
    for (const file of bundle.files) {
      expect(file.content).not.toContain('data-cubolt-page');
      expect(file.content).toContain('<style>');
      expect(file.content).toContain('.home');
    }
  });

  it('uses each page title in its document', () => {
    const editor = makeEditor();
    const bundle = exportPageBundle(editor as never, 'Fallback');
    editor.destroy();

    expect(bundle.files[0].content).toContain('<title>Home page</title>');
    expect(bundle.files[1].content).toContain('<title>About us</title>');
    expect(bundle.files[2].content).toContain('<title>Contact us</title>');
  });
});

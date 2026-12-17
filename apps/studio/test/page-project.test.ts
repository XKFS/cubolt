import { describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';
import { ensurePageMeta, readPageEntries, getSelectedPageId, selectPage } from '../src/pages/page-model';

describe('project page metadata', () => {
  it('survives getProjectData and loadProjectData', () => {
    const editor = grapesjs.init({
      headless: true,
      storageManager: false,
      components: '<h1>Home</h1>',
    });

    const pages = editor.Pages.getAll();
    pages[0].set('cubolt', { name: 'Home', path: '/', title: 'Home page' });
    editor.Pages.add({
      name: 'About',
      component: '<h1>About</h1>',
      cubolt: { name: 'About', path: '/about/', title: 'About us', source: undefined },
    });
    editor.Pages.select(editor.Pages.getAll()[1].getId());

    const saved = editor.getProjectData();
    const active = getSelectedPageId(editor);
    editor.destroy();

    const restored = grapesjs.init({ headless: true, storageManager: false });
    restored.loadProjectData(JSON.parse(JSON.stringify(saved)));
    ensurePageMeta(restored as never);

    const entries = readPageEntries(restored as never);
    expect(entries).toHaveLength(2);
    expect(entries[1]).toMatchObject({ name: 'About', path: '/about/', title: 'About us' });
    selectPage(restored as never, active!);
    expect(getSelectedPageId(restored as never)).toBe(active);
    restored.destroy();
  });
});

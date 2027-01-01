import { describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';
import type { GjsEditor } from '@cubolt/engine';
import {
  FRAMEWORK_FORMAT_IDS,
  isFrameworkFormat,
  previewExportFiles,
} from '../src/editor/export-formats';
import type { FrameworkFormatId } from '../src/editor/export-formats';
import {
  applyFrameworkFileEdit,
  generateFrameworkProject,
  isFrameworkProject,
  mergeFrameworkProject,
} from '../src/editor/framework-project';

function makeEditor() {
  return grapesjs.init({
    headless: true,
    storageManager: false,
    avoidInlineStyle: true,
    components: '<section class="hero"><h1 class="title">Before</h1></section>',
    style: '.hero { color: red; }',
  });
}

function contentOf(files: Array<{ path: string; content: string }>, path: string): string {
  return files.find((file) => file.path === path)?.content ?? '';
}

function titleComponent(editor: ReturnType<typeof makeEditor>) {
  return editor.getWrapper()!.components().at(0)!.components().at(0)!;
}

describe('framework project', () => {
  it('generates source files for every framework format', () => {
    const editor = makeEditor();

    for (const format of FRAMEWORK_FORMAT_IDS) {
      const project = generateFrameworkProject(editor as unknown as GjsEditor, format, 'Example');
      expect(project.format).toBe(format);
      expect(isFrameworkProject(project)).toBe(true);
      expect(project.files.map((file) => file.path)).toEqual(
        previewExportFiles(format, [{ path: '/', title: 'Example' }], 'Example'),
      );
    }

    editor.destroy();
  });

  it('regenerates framework components and CSS after canvas edits', () => {
    const editor = makeEditor();
    const targets: Record<FrameworkFormatId, { file: string; style: string }> = {
      react: { file: 'src/App.jsx', style: 'src/styles.css' },
      vue: { file: 'src/App.vue', style: 'src/styles.css' },
      nextjs: { file: 'app/page.jsx', style: 'app/globals.css' },
      svelte: { file: 'src/App.svelte', style: 'src/styles.css' },
      angular: { file: 'src/app/app.component.html', style: 'src/styles.css' },
    };

    for (const format of FRAMEWORK_FORMAT_IDS) {
      const target = targets[format];
      let project = generateFrameworkProject(editor as unknown as GjsEditor, format, 'Example');
      expect(contentOf(project.files, target.file)).toContain('Before');
      expect(contentOf(project.files, target.style)).toContain('color: red');

      titleComponent(editor).components('After');
      editor.setStyle('.hero { color: blue; }');

      project = generateFrameworkProject(editor as unknown as GjsEditor, format, 'Example');
      expect(contentOf(project.files, target.file)).toContain('After');
      expect(contentOf(project.files, target.file)).not.toContain('Before');
      expect(contentOf(project.files, target.style)).toContain('color: blue');

      // Reset for the next format.
      titleComponent(editor).components('Before');
      editor.setStyle('.hero { color: red; }');
    }

    editor.destroy();
  });

  it('adds a page file for every framework format when a page is added', () => {
    const editor = makeEditor();
    editor.Pages.add({
      name: 'About',
      component: '<h1>About</h1>',
      cubolt: { name: 'About', path: '/about/', title: 'About' },
    });

    const expectedFiles: Record<FrameworkFormatId, string> = {
      react: 'src/pages/AboutPage.jsx',
      vue: 'src/pages/AboutPage.vue',
      nextjs: 'app/about/page.jsx',
      svelte: 'src/pages/AboutPage.svelte',
      angular: 'src/app/pages/about-page.component.html',
    };

    for (const format of FRAMEWORK_FORMAT_IDS) {
      const project = generateFrameworkProject(editor as unknown as GjsEditor, format, 'Example');
      expect(project.files.some((file) => file.path === expectedFiles[format])).toBe(true);
    }

    editor.destroy();
  });

  it('applies edited framework templates and styles back to the canvas', () => {
    const targets: Record<FrameworkFormatId, { file: string; style: string }> = {
      react: { file: 'src/App.jsx', style: 'src/styles.css' },
      vue: { file: 'src/App.vue', style: 'src/styles.css' },
      nextjs: { file: 'app/page.jsx', style: 'app/globals.css' },
      svelte: { file: 'src/App.svelte', style: 'src/styles.css' },
      angular: { file: 'src/app/app.component.html', style: 'src/styles.css' },
    };

    for (const format of FRAMEWORK_FORMAT_IDS) {
      const editor = makeEditor();
      const target = targets[format];
      const project = generateFrameworkProject(editor as unknown as GjsEditor, format, 'Example');

      const template = contentOf(project.files, target.file);
      const editedTemplate = template.replace('Before', 'Edited in code');
      expect(editedTemplate).not.toBe(template);
      const templateResult = applyFrameworkFileEdit(
        editor as unknown as GjsEditor,
        project,
        target.file,
        editedTemplate,
        { title: 'Example' },
      );
      expect(templateResult.role).toBe('template');
      expect(templateResult.applied).toBe(true);
      expect(templateResult.project.edited ?? []).not.toContain(target.file);
      let regenerated = generateFrameworkProject(
        editor as unknown as GjsEditor,
        format,
        'Example',
      );
      expect(contentOf(regenerated.files, target.file)).toContain('Edited in code');
      expect(contentOf(regenerated.files, target.file)).not.toContain('Before');

      const styleResult = applyFrameworkFileEdit(
        editor as unknown as GjsEditor,
        templateResult.project,
        target.style,
        '.hero { color: green; }',
        { title: 'Example' },
      );
      expect(styleResult.role).toBe('style');
      expect(styleResult.applied).toBe(true);
      regenerated = generateFrameworkProject(editor as unknown as GjsEditor, format, 'Example');
      expect(contentOf(regenerated.files, target.style)).toContain('color: green');

      editor.destroy();
    }
  });

  it('maps a multi-page component edit to its own canvas page', () => {
    const editor = makeEditor();
    editor.Pages.add({
      name: 'About',
      component: '<h1>About body</h1>',
      cubolt: { name: 'About', path: '/about/', title: 'About' },
    });

    const project = generateFrameworkProject(editor as unknown as GjsEditor, 'react', 'Example');
    const aboutPath = 'src/pages/AboutPage.jsx';
    const edited = contentOf(project.files, aboutPath).replace('About body', 'Changed about');
    const result = applyFrameworkFileEdit(editor as unknown as GjsEditor, project, aboutPath, edited, {
      title: 'Example',
    });
    expect(result.applied).toBe(true);

    const regenerated = generateFrameworkProject(editor as unknown as GjsEditor, 'react', 'Example');
    expect(contentOf(regenerated.files, aboutPath)).toContain('Changed about');
    expect(contentOf(regenerated.files, 'src/pages/HomePage.jsx')).toContain('Before');
    expect(contentOf(regenerated.files, 'src/pages/HomePage.jsx')).not.toContain('Changed about');

    editor.destroy();
  });

  it('keeps hand-edited config files across canvas regenerations', () => {
    const editor = makeEditor();
    const project = generateFrameworkProject(editor as unknown as GjsEditor, 'react', 'Example');
    const packagePath = 'package.json';
    const editedPackage = contentOf(project.files, packagePath).replace(
      '"version": "0.0.0"',
      '"version": "1.2.3"',
    );
    const result = applyFrameworkFileEdit(editor as unknown as GjsEditor, project, packagePath, editedPackage, {
      title: 'Example',
    });
    expect(result.role).toBe('config');
    expect(result.applied).toBe(false);
    expect(result.project.edited).toEqual([packagePath]);

    titleComponent(editor).components('After');
    const regenerated = generateFrameworkProject(editor as unknown as GjsEditor, 'react', 'Example');
    const merged = mergeFrameworkProject(regenerated, result.project);
    expect(contentOf(merged.files, packagePath)).toContain('"version": "1.2.3"');
    expect(contentOf(merged.files, 'src/App.jsx')).toContain('After');

    editor.destroy();
  });

  it('recognizes only framework formats', () => {
    expect(isFrameworkFormat('react')).toBe(true);
    expect(isFrameworkFormat('svelte')).toBe(true);
    expect(isFrameworkFormat('angular')).toBe(true);
    expect(isFrameworkFormat('single-html')).toBe(false);
    expect(isFrameworkFormat('html-css')).toBe(false);
  });

  it('rejects malformed snapshots', () => {
    expect(isFrameworkProject(null)).toBe(false);
    expect(isFrameworkProject({ format: 'react', files: [{ path: 1 }] })).toBe(false);
    expect(isFrameworkProject({ format: 'single-html', files: [] })).toBe(false);
  });
});

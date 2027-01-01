import { describe, expect, it } from 'vitest';
import { EXPORT_FORMATS } from '../src/editor/export-formats';
import { PROJECT_STARTERS, starterById } from '../src/home/project-starters';

describe('project starters', () => {
  it('lists the website option first, then framework options', () => {
    expect(PROJECT_STARTERS[0].id).toBe('website');
    expect(PROJECT_STARTERS[0].format).toBe('single-html');
    expect(PROJECT_STARTERS.filter((entry) => entry.kind === 'Framework').length).toBeGreaterThan(0);
  });

  it('maps every starter to a real export format and its files', () => {
    const formatIds = new Set(EXPORT_FORMATS.map((format) => format.id));
    const ids = new Set<string>();

    for (const entry of PROJECT_STARTERS) {
      expect(ids.has(entry.id)).toBe(false);
      ids.add(entry.id);
      expect(formatIds.has(entry.format)).toBe(true);
      expect(entry.files.length).toBeGreaterThan(0);
      expect(entry.description).toBeTruthy();
      expect(entry.hint).toBeTruthy();
    }
  });

  it('offers the static and framework starters by name', () => {
    expect(PROJECT_STARTERS.map((entry) => entry.id)).toEqual([
      'website',
      'vanilla',
      'react',
      'vue',
      'nextjs',
      'svelte',
      'angular',
    ]);
    expect(starterById('vanilla')?.format).toBe('html-css');
    expect(starterById('svelte')?.format).toBe('svelte');
    expect(starterById('angular')?.format).toBe('angular');
    for (const entry of PROJECT_STARTERS.filter((item) => item.kind === 'Framework')) {
      expect(entry.description).toContain('canvas edit');
    }
  });

  it('resolves starters by id and returns undefined for other panes', () => {
    expect(starterById('website')).toBe(PROJECT_STARTERS[0]);
    expect(starterById('react')?.format).toBe('react');
    expect(starterById('recent')).toBeUndefined();
  });
});

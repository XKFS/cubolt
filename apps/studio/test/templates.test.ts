import { describe, expect, it } from 'vitest';
import { EXAMPLE_SITE, SITE_TEMPLATES, templateById } from '../src/home/templates';

describe('site templates', () => {
  it('ships a single example website', () => {
    expect(SITE_TEMPLATES).toHaveLength(1);
    expect(SITE_TEMPLATES[0]).toBe(EXAMPLE_SITE);
  });

  it('has unique ids and complete documents', () => {
    const ids = new Set<string>();

    for (const template of SITE_TEMPLATES) {
      expect(template.id).toBeTruthy();
      expect(ids.has(template.id)).toBe(false);
      ids.add(template.id);

      expect(template.name).toBeTruthy();
      expect(template.description).toBeTruthy();
      expect(template.html.trimStart().startsWith('<!DOCTYPE html>')).toBe(true);
      expect(template.html).toContain('<body');
      expect(template.css.trim().length).toBeGreaterThan(0);
      expect(template.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('finds templates by id', () => {
    const first = SITE_TEMPLATES[0];
    expect(templateById(first.id)).toBe(first);
    expect(templateById('does-not-exist')).toBeUndefined();
  });

  it('ships static markup with class-based rules', () => {
    for (const template of SITE_TEMPLATES) {
      expect(template.html).not.toMatch(/<script[\s>]/i);
      expect(template.html).not.toMatch(/<style[\s>]/i);
      expect(template.css).toMatch(/\.[a-z][\w-]*\s*\{/i);
    }
  });
});

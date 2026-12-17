import { describe, expect, it } from 'vitest';
import { normalizeInlineStyles } from '../src/index';

describe('normalizeInlineStyles', () => {
  it('moves inline declarations onto a readable class rule', () => {
    const result = normalizeInlineStyles(
      '<p style="color: red; font-weight: 600">Hi</p>',
      '.lead { margin: 0; }',
    );

    expect(result.migrated).toBe(1);
    expect(result.html).toContain('class="text"');
    expect(result.html).not.toContain('style=');
    expect(result.css).toContain('.lead { margin: 0; }');
    expect(result.css).toContain('.text { color: red; font-weight: 600; }');
  });

  it('avoids class-name collisions with authored classes', () => {
    const result = normalizeInlineStyles(
      '<div class="text"><p style="color: red">Hi</p></div>',
      '',
    );

    expect(result.migrated).toBe(1);
    expect(result.html).toContain('class="text-2"');
    expect(result.css).toContain('.text-2 { color: red; }');
  });

  it('uses an authored data-name when present', () => {
    const result = normalizeInlineStyles(
      '<section data-name="Promo Banner" style="padding: 4px">x</section>',
      '',
    );

    expect(result.html).toContain('class="promo-banner"');
    expect(result.css).toContain('.promo-banner { padding: 4px; }');
  });

  it('leaves markup alone when there is nothing to migrate', () => {
    const html = '<p class="lead">Hi</p>';
    const css = '.lead { margin: 0; }';
    const result = normalizeInlineStyles(html, css);

    expect(result).toEqual({ html, css, migrated: 0 });
  });
});

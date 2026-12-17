import { describe, expect, it } from 'vitest';
import {
  BLOCK_CATEGORIES,
  BLOCK_COUNT,
  BLOCK_LIBRARY,
  SITE_BLOCKS,
  STARTER_CSS,
  STARTER_HTML,
} from '../src/editor/blocks';

const INLINE_STYLE = /\sstyle\s*=/i;

describe('block library', () => {
  it('registers every block with a unique id', () => {
    const ids = BLOCK_LIBRARY.map((block) => block.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(BLOCK_COUNT).toBe(BLOCK_LIBRARY.length);
    expect(SITE_BLOCKS).toHaveLength(BLOCK_COUNT);
    expect(new Set(BLOCK_CATEGORIES)).toEqual(new Set(BLOCK_LIBRARY.map((block) => block.category)));
  });

  it('gives every block markup, styles and a label', () => {
    for (const block of BLOCK_LIBRARY) {
      expect(block.label.trim(), block.id).not.toBe('');
      expect(block.html.trim(), block.id).not.toBe('');
      expect(block.css.trim(), block.id).not.toBe('');
    }
  });

  it('keeps authored markup clean', () => {
    for (const block of BLOCK_LIBRARY) {
      // Inline styles would be migrated to generated classes by GrapesJS, which
      // is exactly the output the library is trying to avoid.
      expect(block.html, block.id).not.toMatch(INLINE_STYLE);
      // IDs are page-global; a reusable section must not ship one.
      expect(block.html, block.id).not.toMatch(/\sid="/);
      expect(block.html, block.id).not.toMatch(/data-gjs-/);
    }
  });

  it('hands each stylesheet to GrapesJS with the shared tokens', () => {
    for (const block of SITE_BLOCKS) {
      const content = String(block.content);
      expect(content, String(block.id)).toContain('<style>');
      expect(content, String(block.id)).toContain(':root');
      expect(content, String(block.id)).toContain('--accent');
      expect(content, String(block.id)).toContain('</style>');
    }
  });

  it('builds the starter page from library blocks', () => {
    const starters = [
      'announcement',
      'nav-simple',
      'hero-split',
      'logos',
      'features-3',
      'cta-center',
      'footer-columns',
    ];

    for (const name of starters) {
      expect(STARTER_HTML, name).toMatch(new RegExp(`class="[^"]*\\b${name}\\b`));
      expect(STARTER_CSS, name).toContain(`.${name}`);
    }

    expect(STARTER_HTML).not.toContain('<style');
    expect(STARTER_HTML).not.toMatch(INLINE_STYLE);
    // The starter must not double the base tokens: blocks carry them on drop,
    // but the initial document includes them exactly once.
    expect(STARTER_CSS.match(/:root/g)).toHaveLength(1);
  });
});

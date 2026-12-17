import { describe, expect, it } from 'vitest';
import {
  isArtifactAttribute,
  isArtifactClass,
  slugify,
  suggestClassName,
} from '../src/index';

describe('naming', () => {
  it('slugifies arbitrary labels into css-friendly names', () => {
    expect(slugify('  Promo Banner  ')).toBe('promo-banner');
    expect(slugify('Café / Menu')).toBe('caf-menu');
    expect(slugify('---')).toBe('');
  });

  it('prefers an explicit name, then the tag role, then a generic fallback', () => {
    expect(suggestClassName({ name: 'Feature Card', tagName: 'div' }, new Set())).toBe('feature-card');
    expect(suggestClassName({ tagName: 'H2' }, new Set())).toBe('heading');
    expect(suggestClassName({}, new Set())).toBe('element');
  });

  it('adds a numeric suffix instead of reusing a taken name', () => {
    const taken = new Set(['heading', 'heading-2', 'heading-3']);
    expect(suggestClassName({ tagName: 'h1' }, taken)).toBe('heading-4');
  });

  it('recognises editor artifact classes and attributes', () => {
    expect(isArtifactClass('gjs-selected')).toBe(true);
    expect(isArtifactClass('gs-layer')).toBe(true);
    expect(isArtifactClass('hero')).toBe(false);

    expect(isArtifactAttribute('data-gjs-type')).toBe(true);
    expect(isArtifactAttribute('data-highlightable')).toBe(true);
    expect(isArtifactAttribute('href')).toBe(false);
  });
});

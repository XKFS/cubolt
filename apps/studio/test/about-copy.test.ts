import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AboutDialog } from '../src/about/AboutDialog';

function renderAbout(): string {
  return renderToStaticMarkup(
    createElement(AboutDialog, {
      open: true,
      onClose: () => {},
      appVersion: '1.2.3',
      isDesktop: true,
      platform: 'win32',
      runtimeVersions: { electron: '45.5.0', chrome: '142.0.0', node: '22.0.0' },
    }),
  );
}

describe('About dialog copy', () => {
  it('states what Cubolt is without marketing copy', () => {
    const html = renderAbout();
    expect(html).toContain('Website editor for designing pages visually or editing HTML and CSS directly.');
    expect(html).not.toMatch(/clean HTML|no lock-in|host anywhere|class-first/i);
  });

  it('shows the version once and does not duplicate menu links', () => {
    const html = renderAbout();
    expect(html.match(/1\.2\.3/g)).toHaveLength(1);
    expect(html).not.toContain('Version');
    expect(html).not.toMatch(/GitHub repository|Report an issue|Releases/i);
  });

  it('credits XKFS without a tagline', () => {
    const html = renderAbout();
    expect(html).toContain('© 2026 XKFS');
    expect(html).not.toContain('Cubolt ·');
  });
});

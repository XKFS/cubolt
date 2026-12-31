import { describe, expect, it } from 'vitest';
import {
  revealInspectorSection,
  searchInspectorSections,
} from '../src/editor/InspectorSearch';

describe('inspector search', () => {
  it('finds sections by title and property, opens collapsed ancestors, and scrolls', () => {
    const panel = document.createElement('div');
    panel.className = 'design-panel';
    panel.scrollTo = (() => {}) as typeof panel.scrollTo;
    panel.innerHTML = `
      <div data-inspector-pane="style">
        <section class="cb-group dec-group--root is-open">
          <div class="cb-group__head">
            <button type="button" class="cb-group__toggle" data-dec-group="decoration">Decoration</button>
          </div>
          <div class="cb-group__body">
            <section class="cb-group">
              <div class="cb-group__head">
                <button type="button" class="cb-group__toggle" data-dec-group="border">Border</button>
              </div>
              <div class="cb-group__body">
                <span class="cb-label">Border width</span>
                <input data-style-input="border-width" />
              </div>
            </section>
          </div>
        </section>
      </div>
      <div data-inspector-pane="settings" hidden>
        <section class="cb-group is-open cb-inspector__attributes">
          <div class="cb-group__head"><span class="cb-group__toggle">Attributes</span></div>
          <div class="cb-group__body"></div>
        </section>
      </div>`;

    panel.addEventListener('click', (event) => {
      const toggle = (event.target as HTMLElement).closest<HTMLButtonElement>('.cb-group__toggle');
      if (!toggle) return;
      toggle.closest('.cb-group')?.classList.toggle('is-open');
    });
    document.body.append(panel);

    const byTitle = searchInspectorSections(panel, 'border');
    expect(byTitle[0].title).toBe('Border');
    expect(byTitle[0].path).toEqual(['Decoration', 'Border']);

    const byProperty = searchInspectorSections(panel, 'border-width');
    expect(byProperty[0].title).toBe('Border');
    expect(byProperty[0].match).toBe('border-width');

    const attribute = searchInspectorSections(panel, 'attributes')[0];
    expect(attribute.tab).toBe('settings');

    const target = byTitle[0];
    expect(revealInspectorSection(panel, target)).toBe(true);
    const group = panel.querySelector<HTMLElement>('[data-dec-group="border"]')!.closest('.cb-group')!;
    expect(group.classList.contains('is-open')).toBe(true);
    expect(group.classList.contains('is-search-target')).toBe(true);

    panel.remove();
  });
});

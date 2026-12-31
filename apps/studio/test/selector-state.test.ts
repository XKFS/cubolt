import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';

/**
 * Selector card state / pseudo / breakpoint controls.
 */
describe('selector states', () => {
  let editor: ReturnType<typeof grapesjs.init>;
  let panel: HTMLDivElement;

  const stateHost = () =>
    panel.querySelector<HTMLElement>('[data-selector-state-host]')!;

  const tick = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

  const click = async (selector: string) => {
    const target = stateHost().querySelector<HTMLButtonElement>(selector);
    expect(target, `missing ${selector}`).toBeTruthy();
    target!.click();
    await tick();
  };

  const styles = () =>
    (editor.StyleManager as any).getSelected()?.getStyle?.() as Record<string, string>;

  beforeAll(async () => {
    panel = document.createElement('div');
    panel.className = 'design-panel';
    const stylesHost = document.createElement('div');
    const selectorsHost = document.createElement('div');
    const selectorStateHost = document.createElement('div');
    selectorStateHost.dataset.selectorStateHost = '';
    const reset = document.createElement('button');
    reset.dataset.selectorReset = '';
    panel.append(stylesHost, selectorsHost, selectorStateHost, reset);
    document.body.append(panel);

    const canvas = document.createElement('div');
    document.body.append(canvas);

    editor = grapesjs.init({
      container: canvas,
      height: '600px',
      width: '900px',
      storageManager: false,
      avoidInlineStyle: true,
      panels: { defaults: [] },
      styleManager: { appendTo: stylesHost },
      selectorManager: {
        appendTo: selectorsHost,
        states: [
          { name: 'hover', label: 'Hover' },
          { name: 'focus', label: 'Focus' },
          { name: 'active', label: 'Active' },
          { name: 'visited', label: 'Visited' },
          { name: 'focus-visible', label: 'Focus-visible' },
          { name: 'disabled', label: 'Disabled' },
          { name: 'checked', label: 'Checked' },
          { name: 'nth-of-type(2n)', label: 'Even/Odd' },
        ],
      },
      deviceManager: {
        devices: [
          { id: 'desktop', name: 'Desktop', width: '' },
          { id: 'tablet', name: 'Tablet', width: '820px' },
          { id: 'mobile', name: 'Mobile', width: '390px' },
        ],
      },
      components: '<section class="hero"><h1 class="title">Hello</h1></section>',
      style: '.hero { display: block; padding: 16px; }',
    });

    const { installRightPaneFeatures } = await import('../src/editor/features');
    await installRightPaneFeatures(editor as never);

    editor.select(editor.getWrapper()!.find('.hero')[0]);
    await tick(120);
  }, 30000);

  afterAll(async () => {
    await tick(20);
    editor?.destroy();
    panel?.remove();
  });

  it('renders element, state, pseudo and breakpoint controls', () => {
    const host = stateHost();
    expect(host.querySelector('input[data-selector-element]')).toBeTruthy();
    expect(host.querySelector('input[data-selector-element]')!.value.startsWith('section#')).toBe(
      true,
    );
    expect(host.querySelectorAll('[data-selector-state]').length).toBe(9);
    expect(host.querySelectorAll('[data-selector-pseudo]').length).toBe(4);
    expect(host.querySelectorAll('[data-selector-device]').length).toBe(3);
    expect(host.querySelector('.sel-note')!.textContent).toContain('Editing');
    expect(host.querySelector('.sel-note')!.textContent).toContain('Desktop');
  });

  it('writes state styles to a pseudo-class rule without touching the base rule', async () => {
    const api = (window as any).CuboltProto;
    await click('[data-selector-state="hover"]');

    expect((editor.Selectors as any).getState()).toBe('hover');
    expect((editor.StyleManager as any).getSelected().selectorsToString()).toBe('.hero:hover');
    expect(
      stateHost().querySelector('[data-selector-state="hover"]')!.getAttribute('aria-selected'),
    ).toBe('true');

    api.setStyle('color', 'rgb(255, 0, 0)');
    await tick();

    const rules = editor.Css.getAll();
    const base = rules.find((rule: any) => rule.selectorsToString() === '.hero');
    const hover = rules.find((rule: any) => rule.selectorsToString() === '.hero:hover');
    expect(base?.getStyle().color).toBeUndefined();
    expect(hover?.getStyle().color).toBe('rgb(255, 0, 0)');
    expect(stateHost().querySelector('.sel-note')!.textContent).toContain('.hero:hover');
    expect(stateHost().querySelector('.sel-note')!.textContent).toContain('1 property set');

    await click('[data-selector-state=""]');
    expect((editor.Selectors as any).getState()).toBe('');
    expect(styles().color).toBeUndefined();
    expect(stateHost().querySelector('.sel-note')!.textContent).toContain('.hero');
  });

  it('composes pseudo-element states with state tabs', async () => {
    const api = (window as any).CuboltProto;
    await click('[data-selector-state="hover"]');
    await click('[data-selector-pseudo="::before"]');

    expect((editor.Selectors as any).getState()).toBe('hover::before');
    expect((editor.StyleManager as any).getSelected().selectorsToString()).toBe(
      '.hero:hover::before',
    );
    expect(
      stateHost()
        .querySelector('[data-selector-pseudo="::before"]')!
        .getAttribute('aria-selected'),
    ).toBe('true');

    api.setStyle('content', '"★"');
    await tick();
    const combined = editor.Css.getAll().find(
      (rule: any) => rule.selectorsToString() === '.hero:hover::before',
    );
    expect(combined?.getStyle().content).toBe('"★"');

    // Pseudo alone (state cleared, pseudo kept) serialises as ::before.
    await click('[data-selector-state=""]');
    expect((editor.Selectors as any).getState()).toBe(':before');
    expect((editor.StyleManager as any).getSelected().selectorsToString()).toBe('.hero::before');
    const contentInput = stateHost().querySelector<HTMLInputElement>('[data-selector-content]');
    expect(contentInput).toBeTruthy();
    expect(contentInput!.value).toBe('');
    contentInput!.value = '"→"';
    contentInput!.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    const beforeRule = editor.Css.getAll().find(
      (rule: any) => rule.selectorsToString() === '.hero::before',
    );
    expect(beforeRule?.getStyle().content).toBe('"→"');
    expect(
      stateHost().querySelector<HTMLInputElement>('[data-selector-content]')!.value,
    ).toBe('"→"');

    // Toggling the active pseudo off returns to the plain state.
    await click('[data-selector-pseudo="::before"]');
    expect((editor.Selectors as any).getState()).toBe('');
    expect((editor.StyleManager as any).getSelected().selectorsToString()).toBe('.hero');
    expect(stateHost().querySelector('[data-selector-content]')).toBeNull();
  });

  it('switches editor breakpoints from the breakpoint tabs', async () => {
    const api = (window as any).CuboltProto;
    await click('[data-selector-device="tablet"]');
    expect((editor as any).getDevice()).toBe('tablet');
    expect(
      stateHost()
        .querySelector('[data-selector-device="tablet"]')!
        .getAttribute('aria-selected'),
    ).toBe('true');

    api.setStyle('padding', '24px');
    await tick();
    const tabletRule = editor.Css.getAll().find(
      (rule: any) =>
        rule.selectorsToString() === '.hero' &&
        String(rule.get('mediaText') || '').includes('820px'),
    );
    expect(tabletRule?.getStyle().padding).toBe('24px');
    expect(stateHost().querySelector('.sel-note')!.textContent).toContain('Tablet');

    await click('[data-selector-device="desktop"]');
    expect((editor as any).getDevice()).toBe('desktop');
    expect(styles().padding).toBe('16px');
  });

  it('resets the state from the selector reset button', async () => {
    await click('[data-selector-state="focus"]');
    expect((editor.Selectors as any).getState()).toBe('focus');
    panel.querySelector<HTMLButtonElement>('[data-selector-reset]')!.click();
    await tick();
    expect((editor.Selectors as any).getState()).toBe('');
    expect(
      stateHost().querySelector('[data-selector-state=""]')!.getAttribute('aria-selected'),
    ).toBe('true');
  });
});

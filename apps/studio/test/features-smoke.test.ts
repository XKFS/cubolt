import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';

/**
 * Integration smoke test: boot the real Style Manager in jsdom, install the
 * right-pane features, then drive a field the way the browser would.
 */
describe('right pane features', () => {
  let editor: ReturnType<typeof grapesjs.init>;
  let panel: HTMLDivElement;

  beforeAll(async () => {
    panel = document.createElement('div');
    panel.className = 'design-panel';
    const stylesHost = document.createElement('div');
    panel.append(stylesHost);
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
      components: '<section class="hero"><h1 class="title">Hello</h1></section>',
      style: '.hero { display: block; } .title { font-size: 32px; }',
    });

    const { installRightPaneFeatures } = await import('../src/editor/features');
    await installRightPaneFeatures(editor as never);
  }, 30000);

  it('replaces sectors and renders the feature hosts', () => {
    const sm = editor.StyleManager as any;
    const ids = sm.getSectors({ array: true }).map((s: any) => s.getId());

    expect(ids).toContain('cubolt-layout');
    expect(ids).toContain('cubolt-type');
    expect(ids).not.toContain('general');
    expect(ids).not.toContain('flex');
    expect(ids).not.toContain('typography');

    const dimension = sm.getSector('dimension');
    const decorations = sm.getSector('decorations');
    expect(
      dimension.getProperties().some((p: any) => p.get('property') === 'cubolt-feature-spacing'),
    ).toBe(true);
    expect(
      decorations.getProperties().some((p: any) => p.get('property') === 'cubolt-feature-gradient'),
    ).toBe(true);

    expect(panel.querySelector('.cubolt-layout')).toBeTruthy();
    expect(panel.querySelector('.ty')).toBeTruthy();
    expect(panel.querySelector('.sp')).toBeTruthy();
    expect(panel.querySelector('.gd')).toBeTruthy();
  });

  it('commits a typed value to the selected rule', async () => {
    const sm = editor.StyleManager as any;
    const component = editor.getWrapper()!.components().at(0)!;
    editor.select(component);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const field = panel.querySelector<HTMLInputElement>('[data-style-input="z-index"]');
    expect(field).toBeTruthy();

    field!.value = '5';
    field!.dispatchEvent(new Event('input', { bubbles: true }));
    field!.dispatchEvent(new Event('change', { bubbles: true }));

    const rule = sm.getSelected();
    expect(rule?.getStyle?.()['z-index']).toBe('5');
  });

  it('commits a unit change to the selected rule', async () => {
    const sm = editor.StyleManager as any;
    const title = editor.getWrapper()!.find('.title')[0];
    editor.select(title);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const unit = panel.querySelector<HTMLSelectElement>(
      '.cubolt-feature-host [data-unit-for="font-size"]',
    );
    expect(unit).toBeTruthy();
    expect(unit!.closest('.gjs-field')?.querySelector<HTMLInputElement>('input')?.value).toBe('32');

    unit!.value = 'em';
    unit!.dispatchEvent(new Event('change', { bubbles: true }));

    expect(sm.getSelected()?.getStyle?.()['font-size']).toBe('32em');
  });

  afterAll(() => {
    (editor as unknown as { destroy?: () => void })?.destroy?.();
    panel.remove();
  });
});

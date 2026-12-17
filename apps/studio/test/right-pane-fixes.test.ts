import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';
import { borderBoxControls } from '../src/editor/border-box';

/**
 * The right-pane polish pass: border tabs + preview cap, and the gradient
 * editor tucked under the border with no presets.
 */
describe('right pane fixes', () => {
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
      plugins: [borderBoxControls],
      styleManager: { appendTo: stylesHost },
      components: '<section class="hero"><h1 class="title">Hello</h1></section>',
      style:
        '.hero { display: block; border-width: 80px; border-style: solid; border-color: #ff6a00; border-radius: 200px; background-image: linear-gradient(135deg, #ff6a00 0%, #4f8cff 100%); }',
    });

    const { installRightPaneFeatures } = await import('../src/editor/features');
    await installRightPaneFeatures(editor as never);

    editor.select(editor.getWrapper()!.find('.hero')[0]);
    await new Promise((resolve) => setTimeout(resolve, 120));
  }, 30000);

  it('shows the gradient below the border and collapsed', () => {
    const decorations = (editor.StyleManager as any).getSector('decorations');
    const names = decorations
      .getProperties()
      .map((property: any) => property.get('property'));

    const border = names.indexOf('border');
    const gradient = names.indexOf('cubolt-feature-gradient');
    expect(border).toBeGreaterThan(-1);
    expect(gradient).toBe(border + 1);

    const host = panel.querySelector<HTMLElement>('.gd');
    expect(host?.querySelector('.gd-toggle')).toBeTruthy();
    expect(host?.querySelector('.gd-stage')).toBeNull();
    expect(host?.querySelector('[data-gd-apply], .gd-preset')).toBeNull();
  });

  it('opens the gradient editor from its button', () => {
    const toggle = panel.querySelector<HTMLButtonElement>('.gd [data-gd-toggle]');
    expect(toggle).toBeTruthy();

    toggle!.click();

    expect(panel.querySelector('.gd [data-gd-toggle]')?.getAttribute('aria-expanded')).toBe('true');
    expect(panel.querySelector('.gd .gd-stage')).toBeTruthy();
    expect(panel.querySelectorAll('.gd [data-gd-apply], .gd-preset').length).toBeGreaterThan(0);
  });

  it('keeps the presets beside the preview and applies one', () => {
    const presets = panel.querySelectorAll<HTMLButtonElement>('.gd [data-gd-apply]');
    expect(presets.length).toBeGreaterThan(1);
    expect(panel.querySelector('.gd [data-gd-save-preset]')).toBeTruthy();

    presets[1].click(); // Sunset

    const style = (editor.getSelected() as unknown as { getStyle: () => Record<string, string> }).getStyle();
    expect(String(style['background-image'])).toContain('#ff9a44');
  });

  it('switches border controls between side and corner tabs', () => {
    const widget = panel.querySelector<HTMLElement>('.cubolt-border-box');
    expect(widget).toBeTruthy();

    const sides = widget!.querySelector<HTMLElement>('[data-pane="sides"]')!;
    const corners = widget!.querySelector<HTMLElement>('[data-pane="corners"]')!;
    expect(sides.hidden).toBe(false);
    expect(corners.hidden).toBe(true);

    widget!.querySelector<HTMLButtonElement>('[data-tab="corners"]')!.click();
    expect(sides.hidden).toBe(true);
    expect(corners.hidden).toBe(false);

    // A side handle brings the side controls back.
    widget!.querySelector<HTMLButtonElement>('[data-scope="top"]')!.click();
    expect(sides.hidden).toBe(false);
    expect(corners.hidden).toBe(true);
  });

  it('caps the preview border and radius and says so', () => {
    const widget = panel.querySelector<HTMLElement>('.cubolt-border-box')!;
    const preview = widget.querySelector<HTMLElement>('[data-preview]')!;
    const cap = widget.querySelector<HTMLElement>('.cubolt-border-box__cap')!;

    expect(preview.style.getPropertyValue('border-top-width')).toBe('12px');
    expect(preview.style.getPropertyValue('border-top-left-radius')).toBe('30px');
    expect(cap.hidden).toBe(false);
    expect(cap.textContent).toBe('Preview capped');
  });

  afterAll(() => {
    (editor as unknown as { destroy?: () => void })?.destroy?.();
    panel.remove();
  });
});

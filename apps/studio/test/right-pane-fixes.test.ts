import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';

/**
 * The unified Decoration card: background layers, gradient editor, border +
 * outline + border image, box shadow and text shadow all drive real CSS on the
 * selected rule.
 */
describe('decoration card', () => {
  let editor: ReturnType<typeof grapesjs.init>;
  let panel: HTMLDivElement;

  const styles = () =>
    (editor.StyleManager as any).getSelected()?.getStyle?.() as Record<string, string>;

  const group = (id: string) => {
    const toggle = panel.querySelector<HTMLElement>(`[data-dec-group="${id}"]`);
    return toggle?.closest<HTMLElement>('.cb-group') ?? null;
  };

  const commit = (input: HTMLInputElement | HTMLSelectElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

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
      style:
        '.hero { display: block; border-width: 2px 1px 2px 1px; border-style: solid; border-color: #bdbdbd; border-radius: 16px; background-image: linear-gradient(135deg, #161616 0%, #6a6a6a 45%, #eaeaea 100%); box-shadow: 0 8px 24px 0 rgba(0, 0, 0, 0.6); text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8); }',
    });

    const { installRightPaneFeatures } = await import('../src/editor/features');
    await installRightPaneFeatures(editor as never);

    editor.select(editor.getWrapper()!.find('.hero')[0]);
    await new Promise((resolve) => setTimeout(resolve, 120));
  }, 30000);

  it('replaces the stock sectors with one Decoration card', () => {
    const sm = editor.StyleManager as any;
    const ids = sm.getSectors({ array: true }).map((s: any) => s.getId());

    expect(ids).toContain('cubolt-decoration');
    expect(ids).not.toContain('background');
    expect(ids).not.toContain('border');
    expect(ids).not.toContain('decorations');
    expect(ids).not.toContain('extra');
    expect(ids).not.toContain('effects');

    expect(group('decoration')!.classList.contains('is-open')).toBe(true);

    for (const id of [
      'background',
      'gradient',
      'border',
      'outline',
      'border-image',
      'shadows',
      'text-shadow',
      'opacity',
      'transform',
      'transition',
    ]) {
      expect(group(id), id).toBeTruthy();
      expect(group(id)!.querySelector('.cb-group__body'), id).toBeTruthy();
    }
  });

  it('reads the existing gradient and edits its type and view', () => {
    const gradient = group('gradient')!;
    const bar = panel.querySelector<HTMLElement>('.cb-gradbar')!;
    expect(bar).toBeTruthy();
    expect(bar.getAttribute('style')).toContain('gradient(');
    expect(panel.querySelectorAll('.cb-stops .cb-stop').length).toBe(3);
    expect(panel.querySelectorAll('.cb-gradbox svg circle').length).toBe(3);

    gradient.querySelector<HTMLButtonElement>('[data-dec-grad-view="preview"]')!.click();
    expect(panel.querySelector<HTMLElement>('[data-dec-grad-pane="preview"]')!.hidden).toBe(false);
    expect(panel.querySelector<HTMLElement>('[data-dec-grad-pane="bar"]')!.hidden).toBe(true);
    expect(panel.querySelector('.cb-gradbox svg circle')).toBeTruthy();

    panel.querySelector<HTMLButtonElement>('[data-dec-grad-view="bar"]')!.click();
    expect(panel.querySelector<HTMLElement>('[data-dec-grad-pane="bar"]')!.hidden).toBe(false);

    // Angle field writes the gradient.
    const angle = panel.querySelector<HTMLInputElement>('input[data-dec="grad-angle"]')!;
    commit(angle, '90');
    expect(styles()['background-image']).toContain('90deg');

    // Switching type preserves the stops.
    const refreshed = group('gradient')!;
    refreshed.querySelector<HTMLButtonElement>('[data-dec-grad-type="radial"]')!.click();
    expect(styles()['background-image']).toContain('radial-gradient');
    expect(styles()['background-image']).toContain('45%');
    group('gradient')!.querySelector<HTMLButtonElement>('[data-dec-grad-type="linear"]')!.click();
    expect(styles()['background-image']).toContain('linear-gradient');
  });

  it('draws the border box and writes border longhands', () => {
    const border = group('border')!;
    const box = border.querySelector<HTMLElement>('.cb-bbox')!;
    expect(box).toBeTruthy();
    expect(box.querySelector<HTMLInputElement>('.cb-bbox__w.t')!.value).toBe('2');
    expect(box.querySelector<HTMLInputElement>('.cb-bbox__w.r')!.value).toBe('1');
    expect(box.querySelector<HTMLInputElement>('.cb-bbox__r.tl')!.value).toBe('16');

    border.querySelector<HTMLButtonElement>('[data-dec-border-style="dashed"]')!.click();
    let style = styles();
    expect(style['border-top-style']).toBe('dashed');
    expect(style['border-bottom-style']).toBe('dashed');
    expect(style['border']).toBeUndefined();

    // Edit one side only.
    const refreshed = group('border')!;
    refreshed.querySelector<HTMLButtonElement>('[data-dec-border-edit="top"]')!.click();
    group('border')!.querySelector<HTMLButtonElement>('[data-dec-border-style="dotted"]')!.click();
    style = styles();
    expect(style['border-top-style']).toBe('dotted');
    expect(style['border-right-style']).toBe('dashed');

    group('border')!.querySelector<HTMLButtonElement>('[data-dec-border-edit="all"]')!.click();
    const width = group('border')!.querySelector<HTMLInputElement>('input[data-dec="border-width"][data-side="top"]')!;
    commit(width, '6');
    expect(styles()['border-top-width']).toBe('6px');

    const radius = group('border')!.querySelector<HTMLInputElement>('input[data-dec="border-radius"][data-corner="top-left"]')!;
    commit(radius, '12');
    expect(styles()['border-top-left-radius']).toBe('12px');

    // The box preview is a thin monochrome outline for side/corner visibility,
    // not a colour or real-width preview.
    const preview = group('border')!.querySelector<HTMLElement>('[data-dec-border-rect]')!;
    const previewStyle = preview.getAttribute('style') || '';
    expect(preview.querySelector('small')).toBeNull();
    expect(previewStyle).toContain('border-color:var(--muted)');
    expect(previewStyle).not.toContain('background');
    expect(previewStyle).not.toContain('6px');
    const widths = /border-width:([^;]+)/.exec(previewStyle)![1].split(/\s+/);
    expect(widths.every((w) => w === '0px' || w === '1px' || w === '2px')).toBe(true);
  });

  it('writes outline and border image properties', () => {
    const outline = group('outline')!;
    outline.querySelector<HTMLButtonElement>('[data-dec-outline-style="dashed"]')!.click();
    expect(styles()['outline-style']).toBe('dashed');

    const width = group('outline')!.querySelector<HTMLInputElement>('input[data-dec="outline-width"]')!;
    commit(width, '3');
    expect(styles()['outline-width']).toBe('3px');

    const offset = group('outline')!.querySelector<HTMLInputElement>('input[data-dec="outline-offset"]')!;
    commit(offset, '4');
    expect(styles()['outline-offset']).toBe('4px');

    const image = group('border-image')!;
    const source = image.querySelector<HTMLInputElement>('input[data-dec="border-image-source"]')!;
    commit(source, 'url(frame.png)');
    expect(styles()['border-image-source']).toBe('url(frame.png)');

    const slice = group('border-image')!.querySelector<HTMLInputElement>('input[data-dec="border-image-slice"]')!;
    commit(slice, '30');
    expect(styles()['border-image-slice']).toBe('30');

    const repeat = group('border-image')!.querySelector<HTMLSelectElement>('select[data-dec="border-image-repeat"]')!;
    commit(repeat, 'round');
    expect(styles()['border-image-repeat']).toBe('round');
  });

  it('previews and edits box shadows and presets', () => {
    const shadows = group('shadows')!;
    const preview = shadows.querySelector<HTMLElement>('.cb-prev__obj--shadow')!;
    expect(preview).toBeTruthy();
    expect(preview.style.boxShadow).toContain('24px');
    expect(shadows.querySelectorAll('.cb-repeat .cb-item').length).toBe(1);
    expect(shadows.querySelector('input[data-dec="shadow-x"]')).toBeTruthy();

    shadows.querySelector<HTMLButtonElement>('[data-dec-shadow-preset="inner"]')!.click();
    expect(styles()['box-shadow']).toContain('inset');

    group('shadows')!.querySelector<HTMLButtonElement>('[data-dec="shadow-add"]')!.click();
    expect(group('shadows')!.querySelectorAll('.cb-repeat .cb-item').length).toBe(2);

    const x = group('shadows')!.querySelector<HTMLInputElement>('input[data-dec="shadow-x"]')!;
    commit(x, '12');
    expect(styles()['box-shadow']).toContain('12px');

    const alpha = group('shadows')!.querySelector<HTMLInputElement>('input[data-dec="shadow-alpha"]')!;
    commit(alpha, '40');
    expect(styles()['box-shadow']).toContain('0.4');
  });

  it('edits text shadow layers', () => {
    const text = group('text-shadow')!;
    const preview = text.querySelector<HTMLElement>('.cb-prev__text')!;
    expect(preview.style.textShadow).toContain('8px');

    const blur = text.querySelector<HTMLInputElement>('input[data-dec="text-shadow-blur"]')!;
    commit(blur, '4');
    expect(styles()['text-shadow']).toContain('4px');

    group('text-shadow')!.querySelector<HTMLButtonElement>('[data-dec="text-shadow-add"]')!.click();
    expect(group('text-shadow')!.querySelectorAll('[data-dec-text-select]').length).toBe(2);

    group('text-shadow')!.querySelector<HTMLButtonElement>('[data-dec="text-shadow-add"]')!.click();
    expect(group('text-shadow')!.querySelectorAll('[data-dec-text-select]').length).toBe(3);
  });

  it('edits opacity, transform and transition effects', () => {
    // Opacity slider and percent field stay in sync and write a 0–1 value.
    const range = group('opacity')!.querySelector<HTMLInputElement>('input[data-dec="opacity-range"]')!;
    const opacity = group('opacity')!.querySelector<HTMLInputElement>('input[data-dec="opacity"]')!;
    expect(opacity.value).toBe('100');
    commit(opacity, '50');
    expect(styles()['opacity']).toBe('0.5');
    expect(group('opacity')!.querySelector<HTMLInputElement>('input[data-dec="opacity-range"]')!.value).toBe('50');
    commit(group('opacity')!.querySelector<HTMLInputElement>('input[data-dec="opacity-range"]')!, '25');
    expect(styles()['opacity']).toBe('0.25');

    // Transform writes a stack of functions and adapts the unit on type change.
    panel.querySelector<HTMLButtonElement>('[data-dec="transform-add"]')!.click();
    expect(styles()['transform']).toBe('rotateZ(0deg)');
    const type = group('transform')!.querySelector<HTMLSelectElement>('[data-dec-transform-type="0"]')!;
    commit(type, 'translateX');
    expect(styles()['transform']).toBe('translateX(0px)');
    const value = group('transform')!.querySelector<HTMLInputElement>('input[data-dec="transform-value"]')!;
    commit(value, '12');
    expect(styles()['transform']).toBe('translateX(12px)');

    panel.querySelector<HTMLButtonElement>('[data-dec="transform-add"]')!.click();
    expect(group('transform')!.querySelectorAll('[data-dec-transform-type]').length).toBe(2);
    const secondType = group('transform')!.querySelector<HTMLSelectElement>('[data-dec-transform-type="1"]')!;
    commit(secondType, 'scaleX');
    const secondValue = group('transform')!.querySelector<HTMLInputElement>('input[data-dec="transform-value"][data-index="1"]')!;
    commit(secondValue, '1.5');
    expect(styles()['transform']).toBe('translateX(12px) scaleX(1.5)');
    panel.querySelector<HTMLButtonElement>('[data-dec-transform-remove="1"]')!.click();
    expect(styles()['transform']).toBe('translateX(12px)');

    // Transition shorthand layers with property, duration unit and timing.
    panel.querySelector<HTMLButtonElement>('[data-dec="transition-add"]')!.click();
    expect(styles()['transition']).toBe('all 0.3s ease');
    const property = group('transition')!.querySelector<HTMLSelectElement>('[data-dec-transition-property="0"]')!;
    commit(property, 'opacity');
    expect(styles()['transition']).toBe('opacity 0.3s ease');
    const duration = group('transition')!.querySelector<HTMLInputElement>('input[data-dec="transition-duration"]')!;
    commit(duration, '250ms');
    expect(styles()['transition']).toBe('opacity 250ms ease');
    const timing = group('transition')!.querySelector<HTMLSelectElement>('[data-dec-transition-timing="0"]')!;
    commit(timing, 'linear');
    expect(styles()['transition']).toBe('opacity 250ms linear');
    panel.querySelector<HTMLButtonElement>('[data-dec="transition-add"]')!.click();
    expect(styles()['transition']).toBe('opacity 250ms linear, all 0.3s ease');
    panel.querySelector<HTMLButtonElement>('[data-dec-transition-remove="1"]')!.click();
    expect(styles()['transition']).toBe('opacity 250ms linear');
  });

  it('resets a group', () => {
    group('text-shadow')!
      .querySelector<HTMLButtonElement>('[data-dec-reset="text-shadow"]')!
      .click();
    expect(styles()['text-shadow']).toBeUndefined();

    group('transform')!.querySelector<HTMLButtonElement>('[data-dec-reset="transform"]')!.click();
    expect(styles()['transform']).toBeUndefined();
    group('transition')!.querySelector<HTMLButtonElement>('[data-dec-reset="transition"]')!.click();
    expect(styles()['transition']).toBeUndefined();
    group('opacity')!.querySelector<HTMLButtonElement>('[data-dec-reset="opacity"]')!.click();
    expect(styles()['opacity']).toBeUndefined();
  });

  it('updates border and radius live while dragging handles', async () => {
    const title = editor.getWrapper()!.find('.title')[0];
    editor.select(title);
    await new Promise((resolve) => setTimeout(resolve, 30));

    const border = group('border')!;
    const rect = border.querySelector<HTMLElement>('[data-dec-border-rect]')!;
    const widthInput = border.querySelector<HTMLInputElement>('.cb-bbox__w.t')!;

    const pointer = (type: string, target: EventTarget, x: number, y: number) =>
      target.dispatchEvent(
        new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }),
      );

    // Dragging a side on an element with no border enables a visible border
    // and patches the widget in place without waiting for pointerup.
    const sideHandle = border.querySelector<HTMLElement>('[data-dec-border-handle="border-top"]')!;
    pointer('pointerdown', sideHandle, 100, 100);
    pointer('pointermove', window, 100, 80);
    expect(styles()['border-top-width']).toBe('20px');
    expect(styles()['border-top-style']).toBe('solid');
    expect(widthInput.value).toBe('20');
    expect(rect.style.borderStyle).toContain('solid');
    pointer('pointerup', window, 100, 80);

    // Corner drags preview the radius live too. The panel re-renders on
    // pointerup, so query the fresh box.
    const refreshed = group('border')!;
    const refreshedRect = refreshed.querySelector<HTMLElement>('[data-dec-border-rect]')!;
    const refreshedRadius = refreshed.querySelector<HTMLInputElement>('.cb-bbox__r.tl')!;
    const cornerHandle = refreshed.querySelector<HTMLElement>('[data-dec-border-handle="corner-top-left"]')!;
    pointer('pointerdown', cornerHandle, 100, 100);
    pointer('pointermove', window, 80, 80);
    expect(styles()['border-top-left-radius']).toBe('20px');
    expect(styles()['border-top-right-radius']).toBe('20px');
    expect(refreshedRadius.value).toBe('20');
    expect(refreshedRect.style.borderRadius).toContain('20px');
    pointer('pointerup', window, 80, 80);
  });

  afterAll(() => {
    (editor as unknown as { destroy?: () => void })?.destroy?.();
    panel.remove();
  });
});

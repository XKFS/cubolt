import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';

/**
 * Animation, Breakpoints and the extended Decoration groups (effects,
 * backdrop, 3D, clip/mask/shape, container/queries).
 */
describe('inspector additions', () => {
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
      deviceManager: {
        devices: [
          { id: 'desktop', name: 'Desktop', width: '' },
          { id: 'tablet', name: 'Tablet', width: '820px' },
          { id: 'mobile', name: 'Mobile', width: '390px' },
        ],
      },
      components: '<section class="hero"><h1 class="title">Hello</h1></section>',
      style: '.hero { display: block; border-width: 2px; border-style: solid; border-color: #bdbdbd; }',
    });

    const { installRightPaneFeatures } = await import('../src/editor/features');
    await installRightPaneFeatures(editor as never);

    editor.select(editor.getWrapper()!.find('.hero')[0]);
    await new Promise((resolve) => setTimeout(resolve, 120));
  }, 30000);

  it('adds standalone Animation and Breakpoints sectors', () => {
    const sm = editor.StyleManager as any;
    const ids = sm.getSectors({ array: true }).map((sector: any) => sector.getId());
    expect(ids).toContain('cubolt-animation');
    expect(ids).toContain('cubolt-breakpoints');
    expect(panel.querySelector('.cubolt-animation')).toBeTruthy();
    expect(panel.querySelector('.cubolt-breakpoints')).toBeTruthy();
  });

  it('drives animation keyframes and longhand properties', () => {
    const anim = () => panel.querySelector<HTMLElement>('.cubolt-animation')!;
    commit(anim().querySelector<HTMLSelectElement>('select[data-anim="name"]')!, 'fade-in');
    expect(styles()['animation-name']).toBe('fade-in');

    const keyframes = () =>
      editor.Css.getAll().filter((rule: any) => rule.get('atRuleType') === 'keyframes');
    expect(keyframes().length).toBeGreaterThanOrEqual(2);

    commit(anim().querySelector<HTMLInputElement>('input[data-anim="duration"]')!, '500');
    expect(styles()['animation-duration']).toBe('500ms');
    commit(anim().querySelector<HTMLInputElement>('input[data-anim="delay"]')!, '120');
    expect(styles()['animation-delay']).toBe('120ms');

    anim().querySelector<HTMLButtonElement>('[data-anim-ease="linear"]')!.click();
    expect(styles()['animation-timing-function']).toBe('linear');

    expect(anim().querySelector('[data-anim-preview]')).toBeNull();
    expect(anim().querySelector('[data-anim-curve]')).toBeTruthy();
    expect(anim().querySelector('[data-anim-bezier-handle="1"]')).toBeTruthy();
    expect(anim().querySelector('[data-anim-bezier-handle="2"]')).toBeTruthy();
    commit(
      anim().querySelector<HTMLInputElement>('input[data-anim="timing"]')!,
      'cubic-bezier(0.2, 0.8, 0.2, 1)',
    );
    expect(styles()['animation-timing-function']).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)');

    commit(anim().querySelector<HTMLInputElement>('input[data-anim="repeat"]')!, '2');
    expect(styles()['animation-iteration-count']).toBe('2');
    anim().querySelector<HTMLButtonElement>('[data-anim-repeat-inf]')!.click();
    expect(styles()['animation-iteration-count']).toBe('infinite');

    commit(anim().querySelector<HTMLSelectElement>('select[data-anim="direction"]')!, 'alternate');
    expect(styles()['animation-direction']).toBe('alternate');
    commit(anim().querySelector<HTMLSelectElement>('select[data-anim="fill"]')!, 'forwards');
    expect(styles()['animation-fill-mode']).toBe('forwards');
    anim().querySelector<HTMLButtonElement>('[data-anim-playstate="paused"]')!.click();
    expect(styles()['animation-play-state']).toBe('paused');

    const before = keyframes().length;
    anim().querySelector<HTMLButtonElement>('[data-anim-add-kf]')!.click();
    expect(keyframes().length).toBeGreaterThanOrEqual(before);

    anim().querySelector<HTMLButtonElement>('[data-anim-reset="animation"]')!.click();
    expect(styles()['animation-name']).toBeUndefined();
    expect(styles()['animation-duration']).toBeUndefined();
    expect(styles()['animation-play-state']).toBeUndefined();
  });

  it('compares breakpoints and resets responsive overrides', () => {
    editor.Css.addRules('@media (max-width: 820px) { .hero { display: flex; padding: 12px; } }');
    panel.querySelector<HTMLButtonElement>('[data-bp-refresh]')!.click();

    const table = panel.querySelector<HTMLElement>('.cubolt-breakpoints .cb-cmp')!;
    expect(table).toBeTruthy();
    expect(Array.from(table.querySelectorAll('thead th')).map((cell) => cell.textContent)).toEqual([
      'Property',
      'Desktop',
      'Tablet',
      'Mobile',
    ]);

    const rowFor = (prop: string) =>
      Array.from(table.querySelectorAll('tbody tr')).find(
        (row) => row.querySelector('.bp-prop')?.textContent === prop,
      );
    const displayCells = Array.from(rowFor('display')!.querySelectorAll('td'));
    expect(displayCells[1].textContent).toBe('block');
    expect(displayCells[1].className).toContain('v-set');
    expect(displayCells[2].textContent).toBe('flex');
    expect(displayCells[2].className).toContain('v-ovr');
    expect(displayCells[3].textContent).toBe('flex');
    expect(displayCells[3].className).toContain('v-inh');

    const tabletReset = panel.querySelector<HTMLButtonElement>('[data-bp-reset="tablet"]')!;
    expect(tabletReset.disabled).toBe(false);
    tabletReset.click();

    const refreshed = panel.querySelector<HTMLElement>('.cubolt-breakpoints .cb-cmp')!;
    const nextRow = Array.from(refreshed.querySelectorAll('tbody tr')).find(
      (row) => row.querySelector('.bp-prop')?.textContent === 'display',
    );
    const nextCells = Array.from(nextRow!.querySelectorAll('td'));
    expect(nextCells[2].textContent).toBe('block');
    expect(nextCells[2].className).toContain('v-inh');
    expect(panel.querySelector<HTMLButtonElement>('[data-bp-reset="tablet"]')!.disabled).toBe(true);
  });

  it('renders the extended decoration groups', () => {
    for (const id of [
      'effects',
      'backdrop',
      'transform',
      '3d',
      'transition',
      'clip-path',
      'mask',
      'shape-outside',
      'container',
      'containment',
    ]) {
      expect(group(id), id).toBeTruthy();
      expect(group(id)!.querySelector('.cb-group__body'), id).toBeTruthy();
    }
  });

  it('edits blend modes and filter stacks', () => {
    commit(group('effects')!.querySelector<HTMLSelectElement>('select[data-dec="mix-blend-mode"]')!, 'multiply');
    expect(styles()['mix-blend-mode']).toBe('multiply');

    panel.querySelector<HTMLButtonElement>('[data-dec-filter-add="blur"]')!.click();
    expect(styles()['filter']).toBe('blur(4px)');
    panel.querySelector<HTMLButtonElement>('[data-dec-filter-add="grayscale"]')!.click();
    expect(styles()['filter']).toBe('blur(4px) grayscale(100%)');

    const amount = group('effects')!.querySelector<HTMLInputElement>('input[data-dec="filter-value"][data-index="0"]')!;
    commit(amount, '8');
    expect(styles()['filter']).toBe('blur(8px) grayscale(100%)');

    const range = group('effects')!.querySelector<HTMLInputElement>('input[data-dec-filter-range="0"]')!;
    range.value = '12';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(styles()['filter']).toBe('blur(12px) grayscale(100%)');

    panel.querySelector<HTMLButtonElement>('[data-dec-filter-remove="1"]')!.click();
    expect(styles()['filter']).toBe('blur(12px)');
    group('effects')!.querySelector<HTMLButtonElement>('[data-dec-reset="effects"]')!.click();
    expect(styles()['filter']).toBeUndefined();
    expect(styles()['mix-blend-mode']).toBeUndefined();
  });

  it('edits backdrop filters', () => {
    commit(group('backdrop')!.querySelector<HTMLInputElement>('input[data-dec="backdrop-blur"]')!, '10');
    expect(styles()['backdrop-filter']).toBe('blur(10px) saturate(120%)');
    commit(group('backdrop')!.querySelector<HTMLInputElement>('input[data-dec="backdrop-saturate"]')!, '150');
    expect(styles()['backdrop-filter']).toBe('blur(10px) saturate(150%)');

    const range = group('backdrop')!.querySelector<HTMLInputElement>('input[data-dec-backdrop-range="blur"]')!;
    range.value = '4';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(styles()['backdrop-filter']).toBe('blur(4px) saturate(150%)');
    group('backdrop')!.querySelector<HTMLButtonElement>('[data-dec-reset="backdrop"]')!.click();
    expect(styles()['backdrop-filter']).toBeUndefined();
  });

  it('edits clip-path, mask and shape-outside', () => {
    group('clip-path')!.querySelector<HTMLButtonElement>('[data-dec-clip="circle"]')!.click();
    expect(styles()['clip-path']).toBe('circle(50% at 50% 50%)');
    commit(
      group('clip-path')!.querySelector<HTMLInputElement>('input[data-dec="clip-path"]')!,
      'polygon(0 0, 100% 0, 100% 100%)',
    );
    expect(styles()['clip-path']).toBe('polygon(0 0, 100% 0, 100% 100%)');

    commit(
      group('mask')!.querySelector<HTMLInputElement>('input[data-dec="mask-image"]')!,
      'linear-gradient(black, transparent)',
    );
    expect(styles()['mask-image']).toBe('linear-gradient(black, transparent)');
    commit(group('mask')!.querySelector<HTMLSelectElement>('select[data-dec="mask-size"]')!, 'cover');
    expect(styles()['mask-size']).toBe('cover');
    commit(group('mask')!.querySelector<HTMLSelectElement>('select[data-dec="mask-repeat"]')!, 'repeat');
    expect(styles()['mask-repeat']).toBe('repeat');
    commit(group('mask')!.querySelector<HTMLSelectElement>('select[data-dec="mask-mode"]')!, 'alpha');
    expect(styles()['mask-mode']).toBe('alpha');

    commit(group('shape-outside')!.querySelector<HTMLSelectElement>('select[data-dec-shape-type]')!, 'circle');
    expect(styles()['shape-outside']).toBe('circle(50% at 50% 50%)');
    commit(group('shape-outside')!.querySelector<HTMLInputElement>('input[data-dec="shape-margin"]')!, '12');
    expect(styles()['shape-margin']).toBe('12px');
  });

  it('edits transform origin, 3D properties and transition curves', () => {
    group('transform')!.querySelector<HTMLButtonElement>('[data-dec-origin="left top"]')!.click();
    expect(styles()['transform-origin']).toBe('left top');

    panel.querySelector<HTMLButtonElement>('[data-dec="transform-add"]')!.click();
    commit(group('transform')!.querySelector<HTMLSelectElement>('[data-dec-transform-type="0"]')!, 'skewX');
    expect(styles()['transform']).toBe('skewX(0deg)');
    commit(group('transform')!.querySelector<HTMLInputElement>('input[data-dec="transform-value"]')!, '12');
    expect(styles()['transform']).toBe('skewX(12deg)');
    panel.querySelector<HTMLButtonElement>('[data-dec-transform-remove="0"]')!.click();

    commit(group('3d')!.querySelector<HTMLInputElement>('input[data-dec="perspective"]')!, '800');
    expect(styles()['perspective']).toBe('800px');
    group('3d')!.querySelector<HTMLButtonElement>('[data-dec-persp-origin="right bottom"]')!.click();
    expect(styles()['perspective-origin']).toBe('right bottom');
    commit(group('3d')!.querySelector<HTMLSelectElement>('select[data-dec="transform-style"]')!, 'preserve-3d');
    expect(styles()['transform-style']).toBe('preserve-3d');
    commit(group('3d')!.querySelector<HTMLSelectElement>('select[data-dec="backface-visibility"]')!, 'hidden');
    expect(styles()['backface-visibility']).toBe('hidden');

    panel.querySelector<HTMLButtonElement>('[data-dec="transition-add"]')!.click();
    expect(styles()['transition']).toBe('all 0.3s ease');
    commit(group('transition')!.querySelector<HTMLInputElement>('input[data-dec="transition-delay"]')!, '200ms');
    expect(styles()['transition']).toBe('all 0.3s ease 200ms');
    group('transition')!.querySelector<HTMLButtonElement>('[data-dec-bezier-preset="ease-in"]')!.click();
    expect(styles()['transition']).toBe('all 0.3s ease-in 200ms');
    commit(
      group('transition')!.querySelector<HTMLInputElement>('input[data-dec="transition-bezier"]')!,
      'cubic-bezier(0.1, 0.2, 0.3, 0.4)',
    );
    expect(styles()['transition']).toBe('all 0.3s cubic-bezier(0.1, 0.2, 0.3, 0.4) 200ms');
    commit(
      group('transition')!.querySelector<HTMLSelectElement>('select[data-dec="transition-behavior"]')!,
      'allow-discrete',
    );
    expect(styles()['transition-behavior']).toBe('allow-discrete');
    group('transition')!.querySelector<HTMLButtonElement>('[data-dec-reset="transition"]')!.click();
    expect(styles()['transition']).toBeUndefined();
    expect(styles()['transition-behavior']).toBeUndefined();
  });

  it('edits container and containment properties', () => {
    commit(group('container')!.querySelector<HTMLSelectElement>('select[data-dec="container-type"]')!, 'inline-size');
    expect(styles()['container-type']).toBe('inline-size');
    commit(group('container')!.querySelector<HTMLInputElement>('input[data-dec="container-name"]')!, 'card');
    expect(styles()['container-name']).toBe('card');

    commit(group('containment')!.querySelector<HTMLSelectElement>('select[data-dec="contain"]')!, 'paint');
    expect(styles()['contain']).toBe('paint');
    commit(group('containment')!.querySelector<HTMLSelectElement>('select[data-dec="content-visibility"]')!, 'auto');
    expect(styles()['content-visibility']).toBe('auto');
    commit(group('containment')!.querySelector<HTMLInputElement>('input[data-dec="contain-intrinsic-size"]')!, '300px 200px');
    expect(styles()['contain-intrinsic-size']).toBe('300px 200px');
  });

  afterAll(() => {
    (editor as unknown as { destroy?: () => void })?.destroy?.();
    panel.remove();
  });
});

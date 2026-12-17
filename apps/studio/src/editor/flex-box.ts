import type { Editor } from 'grapesjs';
import { createNumberField } from './number-field';
import {
  computedStyleFor,
  selectedStyle,
  targetAppliesToSelection,
} from './style-utils';

/**
 * Icon-driven flex layout controls.
 *
 * The built-in Flex sector is a column of dropdowns. This widget replaces the
 * container properties with a compact visual editor: one row per layout
 * decision, each option a labelled icon button. The display toggle lives here
 * too, because flex properties only do something once the element is a flex
 * container.
 *
 * Child-only properties (`order`, `flex-grow`, ...) moved to their own sector
 * by `flexBoxControls()`; they are not container settings and should not sit in
 * the same list.
 */
const FLEX_TYPE = 'cubolt-flex';

const CONTAINER_PROPERTIES = [
  'flex-direction',
  'flex-wrap',
  'justify-content',
  'align-items',
  'align-content',
] as const;

const ITEM_PROPERTIES = ['flex-basis', 'flex-grow', 'flex-shrink', 'order', 'align-self'];

const GAP_UNITS = ['px', 'em', 'rem', '%', 'vw', 'vh'];

interface IconOption {
  value: string;
  label: string;
  icon: string;
}

interface StyleSectorConfig {
  name?: string;
  open?: boolean;
  properties?: unknown[];
}

const svg = (body: string) =>
  `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const frame = (body: string) =>
  `<rect x="1.5" y="1.5" width="17" height="17" rx="2" opacity="0.3"/>${body}`;

const bar = (x: number, y: number, width: number, height: number) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="0.7" fill="currentColor" stroke="none"/>`;

const tile = (x: number, y: number) =>
  `<rect x="${x}" y="${y}" width="3.6" height="3.6" rx="0.8" fill="currentColor" stroke="none"/>`;

const justifyIcon = (positions: number[]) =>
  svg(frame(positions.map((x) => bar(x, 6, 2.6, 8)).join('')));

const alignIcon = (y: number) => svg(frame(bar(5, y, 10, 3)));

const contentIcon = (positions: number[]) =>
  svg(frame(positions.map((y) => bar(4, y, 12, 2.2)).join('')));

const tileRow = (positions: number[], y: number) =>
  positions.map((x) => tile(x, y)).join('');

const DIRECTION: IconOption[] = [
  { value: 'row', label: 'Row', icon: svg('<path d="M3 10h13"/><path d="M12 6l4 4-4 4"/>') },
  {
    value: 'row-reverse',
    label: 'Row reverse',
    icon: svg('<path d="M17 10H4"/><path d="M8 6l-4 4 4 4"/>'),
  },
  { value: 'column', label: 'Column', icon: svg('<path d="M10 3v13"/><path d="M6 12l4 4 4-4"/>') },
  {
    value: 'column-reverse',
    label: 'Column reverse',
    icon: svg('<path d="M10 17V4"/><path d="M6 8l4-4 4 4"/>'),
  },
];

const WRAP: IconOption[] = [
  {
    value: 'nowrap',
    label: 'No wrap',
    icon: svg(tileRow([2.5, 8.2, 13.9], 8.2)),
  },
  {
    value: 'wrap',
    label: 'Wrap',
    icon: svg(tileRow([2.5, 8.2, 13.9], 4.6) + tileRow([2.5, 8.2], 11)),
  },
  {
    value: 'wrap-reverse',
    label: 'Wrap reverse',
    icon: svg(tileRow([2.5, 8.2], 4.6) + tileRow([2.5, 8.2, 13.9], 11)),
  },
];

const JUSTIFY: IconOption[] = [
  { value: 'flex-start', label: 'Start', icon: justifyIcon([2.4, 5.8, 9.2]) },
  { value: 'center', label: 'Center', icon: justifyIcon([5.4, 8.7, 12]) },
  { value: 'flex-end', label: 'End', icon: justifyIcon([8.2, 11.6, 15]) },
  { value: 'space-between', label: 'Space between', icon: justifyIcon([2.2, 8.7, 15.2]) },
  { value: 'space-around', label: 'Space around', icon: justifyIcon([3.4, 8.7, 14]) },
  { value: 'space-evenly', label: 'Space evenly', icon: justifyIcon([2.6, 8.7, 14.8]) },
];

const ALIGN_ITEMS: IconOption[] = [
  { value: 'stretch', label: 'Stretch', icon: svg(frame(bar(5, 4, 10, 12))) },
  { value: 'flex-start', label: 'Start', icon: alignIcon(4) },
  { value: 'center', label: 'Center', icon: alignIcon(8.5) },
  { value: 'flex-end', label: 'End', icon: alignIcon(13) },
  {
    value: 'baseline',
    label: 'Baseline',
    icon: svg(
      frame('<path d="M4 12.5h12" opacity="0.35"/>' + bar(5, 5.5, 4, 7) + bar(11, 7.5, 4, 5)),
    ),
  },
];

const ALIGN_CONTENT: IconOption[] = [
  { value: 'stretch', label: 'Stretch', icon: contentIcon([3.5, 8.4, 13.3]) },
  { value: 'flex-start', label: 'Start', icon: contentIcon([4, 7.3, 10.6]) },
  { value: 'center', label: 'Center', icon: contentIcon([6, 9.3, 12.6]) },
  { value: 'flex-end', label: 'End', icon: contentIcon([7.4, 10.7, 14]) },
  { value: 'space-between', label: 'Space between', icon: contentIcon([3.8, 8.9, 14]) },
  { value: 'space-around', label: 'Space around', icon: contentIcon([4.6, 8.9, 13.2]) },
];

const DISPLAY: { value: string; label: string }[] = [
  { value: 'flex', label: 'Flex' },
  { value: 'inline-flex', label: 'Inline' },
];

const FALLBACKS: Record<(typeof CONTAINER_PROPERTIES)[number], string> = {
  'flex-direction': 'row',
  'flex-wrap': 'nowrap',
  'justify-content': 'flex-start',
  'align-items': 'stretch',
  'align-content': '',
};

const refreshers = new WeakMap<HTMLElement, () => void>();
const cleanups = new WeakMap<HTMLElement, () => void>();

let applying = false;

/**
 * Read the property from the rule being edited, falling back to the element's
 * computed style when that rule actually applies to the selection. Modern
 * browsers report `normal` for unset flex properties; normalise those to the
 * values the buttons represent.
 */
function styleValue(editor: Editor, property: string, fallback: string): string {
  const raw =
    selectedStyle(editor)[property] ||
    (targetAppliesToSelection(editor)
      ? computedStyleFor(editor)?.getPropertyValue(property)?.trim()
      : '') ||
    '';

  if (!raw) return fallback;

  switch (property) {
    case 'justify-content':
      return raw === 'normal' ? 'flex-start' : raw;
    case 'align-items':
    case 'align-content':
      return raw === 'normal' ? 'stretch' : raw;
    default:
      return raw;
  }
}

function createIconGroup(label: string, options: IconOption[]) {
  const row = document.createElement('div');
  row.className = 'cubolt-flex__group';

  const labelEl = document.createElement('span');
  labelEl.className = 'cubolt-flex__label';
  labelEl.textContent = label;

  const group = document.createElement('div');
  group.className = 'cubolt-flex__options';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);

  const buttons = new Map<string, HTMLButtonElement>();

  options.forEach((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cubolt-flex__btn';
    button.dataset.value = option.value;
    button.title = option.label;
    button.setAttribute('aria-label', option.label);
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = option.icon;

    group.appendChild(button);
    buttons.set(option.value, button);
  });

  row.append(labelEl, group);

  return { row, buttons };
}

function createFlexWidget(editor: Editor) {
  const root = document.createElement('div');
  root.className = 'cubolt-flex';

  const displayRow = document.createElement('div');
  displayRow.className = 'cubolt-flex__group';

  const displayLabel = document.createElement('span');
  displayLabel.className = 'cubolt-flex__label';
  displayLabel.textContent = 'Display';

  const displayChips = document.createElement('div');
  displayChips.className = 'cubolt-flex__chips';
  displayChips.setAttribute('role', 'group');
  displayChips.setAttribute('aria-label', 'Display');

  const displayButtons = new Map<string, HTMLButtonElement>();
  DISPLAY.forEach((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cubolt-flex__chip';
    button.dataset.display = option.value;
    button.textContent = option.label;
    button.title = `display: ${option.value}`;
    button.setAttribute('aria-pressed', 'false');

    displayChips.appendChild(button);
    displayButtons.set(option.value, button);
  });

  displayRow.append(displayLabel, displayChips);
  root.appendChild(displayRow);

  const hint = document.createElement('p');
  hint.className = 'cubolt-flex__hint';
  hint.textContent = 'This element is not a flex container yet. Pick Flex or Inline.';
  root.appendChild(hint);

  const direction = createIconGroup('Direction', DIRECTION);
  const wrap = createIconGroup('Wrap', WRAP);
  const justify = createIconGroup('Justify', JUSTIFY);
  const align = createIconGroup('Align', ALIGN_ITEMS);
  const alignContent = createIconGroup('Content', ALIGN_CONTENT);

  root.append(direction.row, wrap.row, justify.row, align.row, alignContent.row);

  const gapRow = document.createElement('div');
  gapRow.className = 'cubolt-flex__group cubolt-flex__gap';
  const gapLabel = document.createElement('span');
  gapLabel.className = 'cubolt-flex__label';
  gapLabel.textContent = 'Gap';
  const gapField = createNumberField({
    units: GAP_UNITS,
    defaultUnit: 'px',
    min: 0,
    max: 9999,
    placeholder: '0',
    label: 'Gap',
  });
  gapRow.append(gapLabel, gapField.el);
  root.appendChild(gapRow);

  const groups: Record<string, ReturnType<typeof createIconGroup>> = {
    'flex-direction': direction,
    'flex-wrap': wrap,
    'justify-content': justify,
    'align-items': align,
    'align-content': alignContent,
  };

  const apply = (patch: Record<string, string>, opts: Record<string, unknown> = {}) => {
    applying = true;
    try {
      editor.StyleManager.addStyleTargets(patch, opts);
    } finally {
      applying = false;
    }
    refresh();
  };

  gapField.onPreview = (value) => apply({ gap: value }, { avoidStore: true });
  gapField.onCommit = (value) => apply({ gap: value });

  CONTAINER_PROPERTIES.forEach((property) => {
    groups[property].buttons.forEach((button, value) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        apply({ [property]: value });
      });
    });
  });

  displayButtons.forEach((button, value) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();

      // Clicking the active display chip turns flex/inline back off.
      const active = styleValue(editor, 'display', 'block') === value;
      apply({ display: active ? '' : value });
    });
  });

  const refresh = (force = false) => {
    const display = styleValue(editor, 'display', 'block');
    const isFlex = display === 'flex' || display === 'inline-flex';
    hint.hidden = isFlex;
    root.classList.toggle('is-off', !isFlex);

    displayButtons.forEach((button, value) => {
      const active = display === value;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    CONTAINER_PROPERTIES.forEach((property) => {
      const current = styleValue(editor, property, FALLBACKS[property]);
      const group = groups[property];

      group.buttons.forEach((button, value) => {
        const active = current === value;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });

    const gap = styleValue(editor, 'gap', '');
    const gapValue = gap === 'normal' ? '' : gap.split(/\s+/)[0];
    gapField.setValue(gapValue, false, force);
  };

  const onTargetUpdate = () => refresh(true);
  const onStyleUpdate = () => {
    if (!applying) refresh();
  };
  const onHistory = () => refresh(true);

  editor.on('style:target', onTargetUpdate);
  editor.on('component:styleUpdate', onStyleUpdate);
  editor.on('styleable:change', onStyleUpdate);
  editor.on('undo', onHistory);
  editor.on('redo', onHistory);

  refresh(true);

  return {
    root,
    refresh,
    destroy: () => {
      editor.off('style:target', onTargetUpdate);
      editor.off('component:styleUpdate', onStyleUpdate);
      editor.off('styleable:change', onStyleUpdate);
      editor.off('undo', onHistory);
      editor.off('redo', onHistory);
    },
  };
}

export function flexBoxControls(editor: Editor) {
  editor.StyleManager.addType(FLEX_TYPE, {
    create() {
      const widget = createFlexWidget(editor);
      refreshers.set(widget.root, widget.refresh);
      cleanups.set(widget.root, widget.destroy);
      return widget.root;
    },
    // The widget owns its inputs and writes styles itself.
    emit() {},
    update({ createdEl }: { createdEl?: HTMLElement }) {
      if (createdEl) refreshers.get(createdEl)?.();
    },
    destroy({ createdEl }: { createdEl?: HTMLElement }) {
      if (!createdEl) return;

      cleanups.get(createdEl)?.();
      cleanups.delete(createdEl);
      refreshers.delete(createdEl);
    },
  });

  const sectors = editor.StyleManager.getConfig('sectors') as StyleSectorConfig[] | undefined;
  const flexIndex = sectors?.findIndex((sector) => sector.name === 'Flex') ?? -1;

  if (!sectors || flexIndex < 0) return;

  // Container layout is visual; child properties are a separate concern.
  sectors[flexIndex].properties = [
    {
      type: FLEX_TYPE,
      name: 'Flex layout',
      property: 'flex',
      className: 'cubolt-flex-property',
      full: true,
    },
  ];

  sectors.splice(flexIndex + 1, 0, {
    name: 'Flex item',
    open: false,
    properties: ITEM_PROPERTIES,
  });
}

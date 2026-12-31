import type { Editor } from 'grapesjs';
import { createNumberField } from './number-field';
import { ColorPickerPopup, pickerColorValue } from './color-picker';
import {
  computedStyleFor,
  displayColor,
  selectedStyle,
  splitUnit,
  targetAppliesToSelection,
} from './style-utils';
import type { StyleRecord } from './style-utils';

/**
 * Combined border and radius controls rendered as a visual box.
 *
 * Sides are border-width handles, corners are radius handles. Clicking a side
 * scopes the border controls to that side; clicking a corner scopes the radius
 * control to that corner; clicking the middle applies to every side/corner.
 * Dragging a side or corner changes its value like a slider.
 *
 * GrapesJS stores styles on the selected CSS rule (or component). The widget
 * reads that rule directly and writes per-side/per-corner longhands, which
 * keeps the controls predictable even when the rule started with a shorthand.
 */
const BOX_TYPE = 'cubolt-box';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
type Side = (typeof SIDES)[number];

const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
type Corner = (typeof CORNERS)[number];

type Scope = 'all' | Side | Corner;
type BorderScope = 'all' | Side;
type RadiusScope = 'all' | Corner;

const BORDER_STYLES = [
  { id: 'solid', label: 'Solid' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'double', label: 'Double' },
  { id: 'groove', label: 'Groove' },
  { id: 'ridge', label: 'Ridge' },
  { id: 'inset', label: 'Inset' },
  { id: 'outset', label: 'Outset' },
];

const BORDER_STYLE_VALUES = new Set([...BORDER_STYLES.map((style) => style.id), 'none', 'hidden']);
const BORDER_WIDTH_KEYWORDS: Record<string, number> = { thin: 1, medium: 3, thick: 5 };
const BORDER_UNITS = ['px', 'em', 'rem', 'vw', 'vh'];
const RADIUS_UNITS = ['px', '%', 'em', 'rem', 'vw', 'vh'];

interface BorderSide {
  width: string;
  style: string;
  color: string;
}

type BorderValues = Record<Side, BorderSide>;
type RadiusValues = Record<Corner, string>;

interface StyleSectorConfig {
  id?: string;
  name?: string;
  properties?: unknown[];
}

interface DragState {
  pointerId: number;
  kind: 'border' | 'radius';
  target: Side | Corner;
  sides: readonly Side[];
  corners: readonly Corner[];
  startX: number;
  startY: number;
  startPx: number;
  lastPx: number;
  moved: boolean;
  startBorder: BorderValues | null;
  startRadius: RadiusValues | null;
  maxPx: number;
}

const refreshers = new WeakMap<HTMLElement, () => void>();
const cleanups = new WeakMap<HTMLElement, () => void>();

let applying = false;

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const cornerLabel = (corner: Corner) => capitalize(corner.replace('-', ' '));

const isSide = (value: Scope): value is Side => (SIDES as readonly string[]).includes(value);

const borderTargets = (scope: BorderScope): readonly Side[] =>
  scope === 'all' ? SIDES : [scope];

const radiusTargets = (scope: RadiusScope): readonly Corner[] =>
  scope === 'all' ? CORNERS : [scope];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Split a CSS value on whitespace, but keep function arguments together so
 * `rgb(0 0 0 / 50%)` is treated as one token.
 */
function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;

  for (const char of value) {
    if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(0, depth - 1);

    if (/\s/.test(char) && depth === 0) {
      if (current) {
        parts.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }

  if (current) parts.push(current);
  return parts;
}

function parseBorderShorthand(value: string): Partial<BorderSide> {
  const result: Partial<BorderSide> = {};

  for (const token of splitTopLevel(value)) {
    const lower = token.toLowerCase();

    if (BORDER_STYLE_VALUES.has(lower)) {
      result.style = lower === 'none' ? '' : lower;
    } else if (/^(thin|medium|thick)$/i.test(token) || /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[a-z%]+)?$/i.test(token)) {
      result.width = token;
    } else if (!result.color) {
      result.color = token;
    }
  }

  return result;
}

function expandFour(value: string): [string, string, string, string] {
  const parts = splitTopLevel(value);

  if (parts.length === 0) return ['', '', '', ''];
  if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]];
  if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]];
  if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]];
  return [parts[0], parts[1], parts[2], parts[3]];
}

function readBorder(style: StyleRecord): BorderValues {
  const base: BorderSide = { width: '', style: '', color: '' };

  if (style.border) Object.assign(base, parseBorderShorthand(style.border));

  const widths = style['border-width'] ? expandFour(style['border-width']) : null;
  const styles = style['border-style'] ? expandFour(style['border-style']) : null;
  const colors = style['border-color'] ? expandFour(style['border-color']) : null;
  const result = {} as BorderValues;

  SIDES.forEach((side, index) => {
    const sideValue: BorderSide = { ...base };

    if (widths) sideValue.width = widths[index];
    if (styles) sideValue.style = styles[index] === 'none' ? '' : styles[index];
    if (colors) sideValue.color = colors[index];

    const sideShorthand = style[`border-${side}`];
    if (sideShorthand) Object.assign(sideValue, parseBorderShorthand(sideShorthand));

    const sideWidth = style[`border-${side}-width`];
    const sideStyle = style[`border-${side}-style`];
    const sideColor = style[`border-${side}-color`];

    if (sideWidth) sideValue.width = sideWidth;
    if (sideStyle) sideValue.style = sideStyle === 'none' ? '' : sideStyle;
    if (sideColor) sideValue.color = sideColor;

    result[side] = sideValue;
  });

  return result;
}

function readRadius(style: StyleRecord): RadiusValues {
  const shorthand = style['border-radius'] || '';
  // Elliptical radii use a slash; the box control edits the horizontal part.
  const expanded = shorthand ? expandFour(shorthand.split('/')[0]) : ['', '', '', ''];
  const result: RadiusValues = {
    'top-left': expanded[0],
    'top-right': expanded[1],
    'bottom-right': expanded[2],
    'bottom-left': expanded[3],
  };

  CORNERS.forEach((corner) => {
    const value = style[`border-${corner}-radius`];
    if (value) result[corner] = value;
  });

  return result;
}

const isZeroLength = (value: string): boolean => {
  const { number } = splitUnit(value);
  const numeric = Number(number);
  return Number.isFinite(numeric) && numeric === 0;
};

/** Computed colors arrive as `rgb(...)`; show hex when fully opaque. */
function normalizeComputedColor(value: string): string {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(
    value.trim(),
  );
  if (!match) return value;

  const [, r, g, b, alpha] = match;
  if (alpha !== undefined && alpha !== '1' && alpha !== '1.0') return value;

  return `#${[r, g, b]
    .map((part) => Number(part).toString(16).padStart(2, '0'))
    .join('')}`;
}

function readComputedBorder(cs: CSSStyleDeclaration): BorderValues {
  const result = {} as BorderValues;

  SIDES.forEach((side) => {
    const style = cs.getPropertyValue(`border-${side}-style`).trim();
    const width = cs.getPropertyValue(`border-${side}-width`).trim();
    const color = cs.getPropertyValue(`border-${side}-color`).trim();
    const visible = Boolean(style) && style !== 'none' && style !== 'hidden' && !isZeroLength(width);

    result[side] = visible
      ? { width, style, color: normalizeComputedColor(color) }
      : { width: '', style: '', color: '' };
  });

  return result;
}

function readComputedRadius(cs: CSSStyleDeclaration): RadiusValues {
  const result = {} as RadiusValues;

  CORNERS.forEach((corner) => {
    const raw = cs.getPropertyValue(`border-${corner}-radius`).trim();
    const value = raw.split('/')[0].trim().split(/\s+/)[0] || '';
    result[corner] = value && !isZeroLength(value) ? value : '';
  });

  return result;
}

/**
 * The rule being edited plus whatever the element already renders from other
 * matching rules (tag selectors, additional classes, imported stylesheets).
 * Rule values win so the widget still reflects unsaved rule state.
 */
function effectiveBorder(editor: Editor, style: StyleRecord): BorderValues {
  const rule = readBorder(style);
  const cs = targetAppliesToSelection(editor) ? computedStyleFor(editor) : null;
  if (!cs) return rule;

  const computed = readComputedBorder(cs);
  const result = {} as BorderValues;

  SIDES.forEach((side) => {
    result[side] = {
      width: rule[side].width || computed[side].width,
      style: rule[side].style || computed[side].style,
      color: rule[side].color || computed[side].color,
    };
  });

  return result;
}

function effectiveRadius(editor: Editor, style: StyleRecord): RadiusValues {
  const rule = readRadius(style);
  const cs = targetAppliesToSelection(editor) ? computedStyleFor(editor) : null;
  if (!cs) return rule;

  const computed = readComputedRadius(cs);
  const result = {} as RadiusValues;

  CORNERS.forEach((corner) => {
    result[corner] = rule[corner] || computed[corner];
  });

  return result;
}

function commonValue<T>(values: T[]): T | null {
  if (!values.length) return null;
  const [first] = values;
  return values.every((value) => value === first) ? first : null;
}

function lengthToPx(value: string, reference: number): number {
  const { number, unit } = splitUnit(value);
  const numeric = Number(number);
  if (!Number.isFinite(numeric)) return 0;

  switch (unit.toLowerCase()) {
    case '':
    case 'px':
      return numeric;
    case 'em':
    case 'rem':
      return numeric * 16;
    case 'vw':
      return (numeric / 100) * window.innerWidth;
    case 'vh':
      return (numeric / 100) * window.innerHeight;
    case '%':
      return (numeric / 100) * reference;
    default:
      return numeric;
  }
}

function borderWidthToPx(value: string): number {
  const keyword = BORDER_WIDTH_KEYWORDS[value.trim().toLowerCase()];
  return keyword ?? lengthToPx(value, 0);
}

function dragDelta(target: Side | Corner, dx: number, dy: number): number {
  switch (target) {
    case 'top':
      return -dy;
    case 'bottom':
      return dy;
    case 'left':
      return -dx;
    case 'right':
      return dx;
    case 'top-left':
      return (-dx - dy) / 2;
    case 'top-right':
      return (dx - dy) / 2;
    case 'bottom-right':
      return (dx + dy) / 2;
    case 'bottom-left':
      return (-dx + dy) / 2;
  }
}

interface ColorField {
  el: HTMLElement;
  text: HTMLInputElement;
  setValue: (value: string, mixed?: boolean, force?: boolean, preview?: string) => void;
  getValue: () => string;
  onOpen: () => void;
  onPreview: (value: string) => void;
  onCommit: (value: string) => void;
  destroy: () => void;
}

function createColorField(editor: Editor): ColorField {
  const el = document.createElement('div');
  el.className = 'cubolt-border-colors';

  const swatch = document.createElement('div');
  swatch.className = 'cubolt-border-colors__swatch';
  swatch.setAttribute('role', 'button');
  swatch.setAttribute('tabindex', '0');
  swatch.setAttribute('aria-label', 'Border color picker');

  const text = document.createElement('input');
  text.type = 'text';
  text.autocomplete = 'off';
  text.className = 'cubolt-border-colors__text';
  text.setAttribute('aria-label', 'Border color');
  text.placeholder = '—';

  el.append(swatch, text);

  const field: ColorField = {
    el,
    text,
    setValue: () => {},
    getValue: () => text.value.trim(),
    onOpen: () => {},
    onPreview: () => {},
    onCommit: () => {},
    destroy: () => {},
  };

  let changed = false;
  let destroyed = false;
  let currentColor = '#000000';

  const paint = (value: string) => {
    swatch.style.backgroundColor = value || 'transparent';
  };

  const openPicker = () => {
    changed = false;
    field.onOpen();

    ColorPickerPopup.toggle({
      anchor: swatch,
      color: currentColor,
      onChange: (color) => {
        changed = true;
        const value = pickerColorValue(color);
        currentColor = value;
        text.value = value;
        paint(value);
        field.onPreview(value);
      },
      onClose: () => {
        if (destroyed || !changed) return;
        changed = false;
        field.onCommit(currentColor);
      },
    });
  };

  field.setValue = (value, mixed = false, force = false, preview) => {
    if (force || document.activeElement !== text) {
      text.value = value;
      text.placeholder = mixed ? 'Mixed' : '—';
    }

    if (value) {
      const swatchColor = preview || value;
      currentColor = swatchColor;
      paint(swatchColor);
    } else {
      paint('');
    }
  };

  field.destroy = () => {
    destroyed = true;
    ColorPickerPopup.close();
  };

  swatch.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openPicker();
  });

  swatch.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    openPicker();
  });

  return field;
}

function applyBorderEdit(
  editor: Editor,
  mutate: (values: BorderValues) => void,
  opts: Record<string, unknown> = {},
) {
  const values = effectiveBorder(editor, selectedStyle(editor));
  mutate(values);

  const patch: StyleRecord = {};
  SIDES.forEach((side) => {
    patch[`border-${side}-width`] = values[side].width;
    patch[`border-${side}-style`] = values[side].style;
    patch[`border-${side}-color`] = values[side].color;
    patch[`border-${side}`] = '';
  });
  patch.border = '';
  patch['border-width'] = '';
  patch['border-style'] = '';
  patch['border-color'] = '';

  applying = true;
  try {
    editor.StyleManager.addStyleTargets(patch, opts);
  } finally {
    applying = false;
  }
}

function applyRadiusEdit(
  editor: Editor,
  mutate: (values: RadiusValues) => void,
  opts: Record<string, unknown> = {},
) {
  const values = effectiveRadius(editor, selectedStyle(editor));
  mutate(values);

  const patch: StyleRecord = {};
  CORNERS.forEach((corner) => {
    patch[`border-${corner}-radius`] = values[corner];
  });
  patch['border-radius'] = '';

  applying = true;
  try {
    editor.StyleManager.addStyleTargets(patch, opts);
  } finally {
    applying = false;
  }
}

function createBoxWidget(editor: Editor) {
  let borderScope: BorderScope = 'all';
  let radiusScope: RadiusScope = 'all';
  let suppressClick = false;

  const root = document.createElement('div');
  root.className = 'cubolt-border-box';

  const box = document.createElement('div');
  box.className = 'cubolt-border-box__box';
  box.innerHTML = `
    <div class="cubolt-border-box__guide" data-guide></div>
    <div class="cubolt-border-box__preview" data-preview></div>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--top" data-scope="top" title="Top border"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--right" data-scope="right" title="Right border"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--bottom" data-scope="bottom" title="Bottom border"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--left" data-scope="left" title="Left border"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--corner cubolt-border-box__hit--top-left" data-scope="top-left" title="Top left radius"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--corner cubolt-border-box__hit--top-right" data-scope="top-right" title="Top right radius"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--corner cubolt-border-box__hit--bottom-right" data-scope="bottom-right" title="Bottom right radius"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--corner cubolt-border-box__hit--bottom-left" data-scope="bottom-left" title="Bottom left radius"></button>
    <button type="button" class="cubolt-border-box__hit cubolt-border-box__hit--center" data-scope="all" title="All sides and corners">All</button>
  `;
  root.appendChild(box);

  const meta = document.createElement('div');
  meta.className = 'cubolt-border-box__meta';

  const scopeLabel = document.createElement('div');
  scopeLabel.className = 'cubolt-border-box__scope';

  const capNote = document.createElement('span');
  capNote.className = 'cubolt-border-box__cap';
  capNote.textContent = 'Preview capped';
  capNote.hidden = true;

  meta.append(scopeLabel, capNote);
  root.appendChild(meta);

  const controls = document.createElement('div');
  controls.className = 'cubolt-border-box__controls';
  root.appendChild(controls);

  // Sides and corners are two halves of the same widget. Only one set of
  // controls shows at a time; clicking a handle or a scope chip switches tab.
  let activeTab: 'sides' | 'corners' = 'sides';

  const tabs = new Map<'sides' | 'corners', HTMLButtonElement>();
  const tabBar = document.createElement('div');
  tabBar.className = 'cubolt-border-tabs';
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', 'Border part');

  (
    [
      ['sides', 'Sides'],
      ['corners', 'Corners'],
    ] as const
  ).forEach(([id, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cubolt-border-tab';
    button.dataset.tab = id;
    button.textContent = label;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', 'false');
    tabBar.appendChild(button);
    tabs.set(id, button);
  });

  controls.appendChild(tabBar);

  const sidesPane = document.createElement('div');
  sidesPane.className = 'cubolt-border-pane';
  sidesPane.dataset.pane = 'sides';
  sidesPane.setAttribute('role', 'tabpanel');
  controls.appendChild(sidesPane);

  const cornersPane = document.createElement('div');
  cornersPane.className = 'cubolt-border-pane';
  cornersPane.dataset.pane = 'corners';
  cornersPane.setAttribute('role', 'tabpanel');
  controls.appendChild(cornersPane);

  const createRow = (label: string, field: HTMLElement) => {
    const row = document.createElement('div');
    row.className = 'feat-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'feat-row__label';
    labelEl.textContent = label;

    const fieldEl = document.createElement('div');
    fieldEl.className = 'feat-row__field';
    fieldEl.appendChild(field);

    row.append(labelEl, fieldEl);
    return row;
  };

  const createScopeChips = (
    label: string,
    items: { id: string; text: string; title: string }[],
  ) => {
    const group = document.createElement('div');
    group.className = 'cb-seg cb-seg--5';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `${label} scope`);

    const buttons = new Map<string, HTMLButtonElement>();

    items.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cb-seg__btn';
      button.dataset.chip = item.id;
      button.textContent = item.text;
      button.title = item.title;
      button.setAttribute('aria-label', item.title);
      button.setAttribute('aria-pressed', 'false');
      group.appendChild(button);
      buttons.set(item.id, button);
    });

    return { row: createRow(label, group), buttons };
  };

  const borderControls = document.createElement('div');
  borderControls.className = 'cubolt-border-box__border-controls';
  sidesPane.appendChild(borderControls);

  const sideScopes = createScopeChips('Side', [
    { id: 'all', text: 'All', title: 'All sides' },
    { id: 'top', text: 'Top', title: 'Top side' },
    { id: 'right', text: 'Right', title: 'Right side' },
    { id: 'bottom', text: 'Bottom', title: 'Bottom side' },
    { id: 'left', text: 'Left', title: 'Left side' },
  ]);
  borderControls.appendChild(sideScopes.row);

  const widthField = createNumberField({
    units: BORDER_UNITS,
    defaultUnit: 'px',
    min: 0,
    max: 999,
    label: 'Border width',
  });
  borderControls.appendChild(createRow('Width', widthField.el));

  const styles = document.createElement('div');
  styles.className = 'cubolt-border-styles';
  styles.setAttribute('role', 'group');
  styles.setAttribute('aria-label', 'Border style');

  const styleButtons = new Map<string, HTMLButtonElement>();
  BORDER_STYLES.forEach((style) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cubolt-border-style';
    button.dataset.style = style.id;
    button.title = style.label;
    button.setAttribute('aria-label', style.label);
    button.setAttribute('aria-pressed', 'false');

    const icon = document.createElement('span');
    icon.className = 'cubolt-border-style__icon';
    icon.dataset.style = style.id;
    button.appendChild(icon);

    styles.appendChild(button);
    styleButtons.set(style.id, button);
  });
  borderControls.appendChild(createRow('Style', styles));

  const colorField = createColorField(editor);
  borderControls.appendChild(createRow('Color', colorField.el));

  const radiusControls = document.createElement('div');
  radiusControls.className = 'cubolt-border-box__radius-controls';
  cornersPane.appendChild(radiusControls);

  const cornerScopes = createScopeChips('Corner', [
    { id: 'all', text: 'All', title: 'All corners' },
    { id: 'top-left', text: 'TL', title: 'Top left corner' },
    { id: 'top-right', text: 'TR', title: 'Top right corner' },
    { id: 'bottom-right', text: 'BR', title: 'Bottom right corner' },
    { id: 'bottom-left', text: 'BL', title: 'Bottom left corner' },
  ]);
  radiusControls.appendChild(cornerScopes.row);

  const radiusField = createNumberField({
    units: RADIUS_UNITS,
    defaultUnit: 'px',
    min: 0,
    max: 9999,
    label: 'Border radius',
  });
  const radiusRow = createRow('Radius', radiusField.el);
  radiusControls.appendChild(radiusRow);

  const preview = box.querySelector<HTMLElement>('[data-preview]')!;
  const guide = box.querySelector<HTMLElement>('[data-guide]')!;

  // The visual box only shows so much: a 999px border or radius would paint
  // over the whole preview and stop being useful. Clamp what the box draws
  // (the canvas still renders the real value) and say when it happened.
  // Keep this in step with `.cubolt-border-box__box` in app.css:
  // height 104 - 2 * inset 22 = 60px preview.
  const PREVIEW_MAX_BORDER_WIDTH = 12;
  const PREVIEW_REFERENCE = 60;

  const clampPreviewWidth = (value: string) => {
    const raw = value || '0';
    const px = borderWidthToPx(raw);
    return px > PREVIEW_MAX_BORDER_WIDTH
      ? { value: `${PREVIEW_MAX_BORDER_WIDTH}px`, capped: true }
      : { value: raw, capped: false };
  };

  const clampPreviewRadius = (value: string) => {
    const raw = value || '0';
    const px = lengthToPx(raw, PREVIEW_REFERENCE);
    const max = PREVIEW_REFERENCE / 2;
    return px > max
      ? { value: `${Math.round(max * 2) / 2}px`, capped: true }
      : { value: raw, capped: false };
  };

  const refresh = (force = false) => {
    const style = selectedStyle(editor);
    const borderValues = effectiveBorder(editor, style);
    const radiusValues = effectiveRadius(editor, style);

    tabs.forEach((button, id) => {
      const active = activeTab === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    sidesPane.hidden = activeTab !== 'sides';
    cornersPane.hidden = activeTab !== 'corners';

    let capped = false;

    SIDES.forEach((side) => {
      const value = borderValues[side];
      const width = value.width || (value.style ? 'medium' : '0');
      const shown = clampPreviewWidth(width);
      capped = capped || shown.capped;
      const color = displayColor(editor, `border-${side}-color`, value.color);
      preview.style.setProperty(`border-${side}-width`, shown.value);
      preview.style.setProperty(`border-${side}-style`, value.style || 'none');
      preview.style.setProperty(`border-${side}-color`, color || 'currentColor');
    });

    CORNERS.forEach((corner) => {
      const shown = clampPreviewRadius(radiusValues[corner] || '0');
      capped = capped || shown.capped;
      preview.style.setProperty(`border-${corner}-radius`, shown.value);
      // The dashed guide sits under the preview border, so it makes the radius
      // visible even when no border is set.
      guide.style.setProperty(`border-${corner}-radius`, shown.value);
    });

    box.classList.toggle('is-capped', capped);
    capNote.hidden = !capped;

    box.querySelectorAll<HTMLElement>('[data-scope]').forEach((button) => {
      const id = button.dataset.scope as Scope;
      const active =
        id === 'all'
          ? borderScope === 'all' && radiusScope === 'all'
          : isSide(id)
            ? borderScope === id
            : radiusScope === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    sideScopes.buttons.forEach((button, id) => {
      const active = borderScope === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    cornerScopes.buttons.forEach((button, id) => {
      const active = radiusScope === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    scopeLabel.textContent = `Border: ${
      borderScope === 'all' ? 'all sides' : capitalize(borderScope)
    } · Radius: ${radiusScope === 'all' ? 'all corners' : cornerLabel(radiusScope)}`;

    const sides = borderTargets(borderScope);
    const corners = radiusTargets(radiusScope);
    const scopedSides = sides.map((side) => borderValues[side]);

    const width = commonValue(scopedSides.map((value) => value.width));
    widthField.setValue(width ?? '', width === null, force);

    const borderStyle = commonValue(scopedSides.map((value) => value.style));
    styleButtons.forEach((button, id) => {
      const active = borderStyle === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const color = commonValue(scopedSides.map((value) => value.color));
    // The token stays in the text field; only the swatch shows the resolved
    // colour, so editing a `var(--…)` declaration is still possible.
    const colorPreview = color ? displayColor(editor, `border-${sides[0]}-color`, color) : '';
    colorField.setValue(color ?? '', color === null, force, colorPreview);

    const radius = commonValue(corners.map((corner) => radiusValues[corner]));
    radiusField.setValue(radius ?? '', radius === null, force);
  };

  tabs.forEach((button, id) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      activeTab = id;
      refresh();
    });
  });

  sideScopes.buttons.forEach((button, id) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      borderScope = id as BorderScope;
      activeTab = 'sides';
      refresh();
    });
  });

  cornerScopes.buttons.forEach((button, id) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      radiusScope = id as RadiusScope;
      activeTab = 'corners';
      refresh();
    });
  });

  const applyWidthValue = (width: string, opts: Record<string, unknown> = {}) => {
    const targets = borderTargets(borderScope);
    if (!targets.length) return;

    applyBorderEdit(
      editor,
      (values) => {
        targets.forEach((side) => {
          values[side].width = width;
          if (width && width !== '0' && !values[side].style) values[side].style = 'solid';
          if (width && !values[side].color) values[side].color = 'currentColor';
        });
      },
      opts,
    );
    refresh();
  };

  widthField.onPreview = (value) => applyWidthValue(value, { avoidStore: true });
  widthField.onCommit = (value) => applyWidthValue(value);

  styles.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.cubolt-border-style');
    if (!button) return;

    event.preventDefault();
    event.stopPropagation();

    const targets = borderTargets(borderScope);
    if (!targets.length) return;

    const styleId = button.dataset.style || '';
    const values = effectiveBorder(editor, selectedStyle(editor));
    const current = commonValue(targets.map((side) => values[side].style));
    const next = current === styleId ? '' : styleId;

    applyBorderEdit(editor, (nextValues) => {
      targets.forEach((side) => {
        nextValues[side].style = next;
        if (next) {
          if (!nextValues[side].width) nextValues[side].width = '1px';
          if (!nextValues[side].color) nextValues[side].color = 'currentColor';
        }
      });
    });
    refresh();
  });

  const applyColor = (value: string, opts: Record<string, unknown> = {}) => {
    const targets = borderTargets(borderScope);
    if (!targets.length) return;

    applyBorderEdit(
      editor,
      (values) => {
        targets.forEach((side) => {
          values[side].color = value;
          if (value && !values[side].style) values[side].style = 'solid';
          if (value && !values[side].width) values[side].width = '1px';
        });
      },
      opts,
    );
  };

  colorField.onPreview = (value) => applyColor(value, { avoidStore: true });
  colorField.onCommit = (value) => {
    applyColor(value);
    refresh();
  };

  colorField.text.addEventListener('change', () => {
    applyColor(colorField.getValue());
    refresh();
  });

  const applyRadiusValue = (radius: string, opts: Record<string, unknown> = {}) => {
    const targets = radiusTargets(radiusScope);
    if (!targets.length) return;

    applyRadiusEdit(
      editor,
      (values) => {
        targets.forEach((corner) => {
          values[corner] = radius;
        });
      },
      opts,
    );
    refresh();
  };

  radiusField.onPreview = (value) => applyRadiusValue(value, { avoidStore: true });
  radiusField.onCommit = (value) => applyRadiusValue(value);

  const restoreDragStart = (drag: DragState) => {
    if (drag.kind === 'border') {
      const start = drag.startBorder!;
      applyBorderEdit(
        editor,
        (values) => {
          SIDES.forEach((side) => {
            values[side] = { ...start[side] };
          });
        },
        { avoidStore: true },
      );
    } else {
      const start = drag.startRadius!;
      applyRadiusEdit(
        editor,
        (values) => {
          CORNERS.forEach((corner) => {
            values[corner] = start[corner];
          });
        },
        { avoidStore: true },
      );
    }
  };

  const applyDragValue = (
    drag: DragState,
    value: number,
    opts: Record<string, unknown>,
  ) => {
    if (drag.kind === 'border') {
      applyBorderEdit(
        editor,
        (values) => {
          drag.sides.forEach((side) => {
            values[side].width = `${value}px`;
            if (value > 0) {
              if (!values[side].style) values[side].style = 'solid';
              if (!values[side].color) values[side].color = 'currentColor';
            }
          });
        },
        opts,
      );
    } else {
      applyRadiusEdit(
        editor,
        (values) => {
          drag.corners.forEach((corner) => {
            values[corner] = `${value}px`;
          });
        },
        opts,
      );
    }
  };

  const finishDrag = (drag: DragState, commit: boolean) => {
    if (!drag.moved) return;

    restoreDragStart(drag);

    if (commit && drag.lastPx !== drag.startPx) {
      // Apply the final value with tracking so the whole drag is one undo step.
      applyDragValue(drag, drag.lastPx, {});
    }

    refresh();
  };

  const startDrag = (event: PointerEvent) => {
    const targetEl = (event.target as HTMLElement).closest<HTMLElement>('[data-scope]');
    if (!targetEl) return;

    const nextScope = targetEl.dataset.scope as Scope;
    // The center is click-only; it sets both scopes to all.
    if (nextScope === 'all') return;

    event.stopPropagation();

    const kind = isSide(nextScope) ? 'border' : 'radius';
    activeTab = kind === 'border' ? 'sides' : 'corners';

    if (kind === 'border' && borderScope !== 'all') borderScope = nextScope as Side;
    if (kind === 'radius' && radiusScope !== 'all') radiusScope = nextScope as Corner;

    const sides = kind === 'border' ? borderTargets(borderScope) : [];
    const corners = kind === 'radius' ? radiusTargets(radiusScope) : [];

    refresh();

    const style = selectedStyle(editor);
    const previewRect = preview.getBoundingClientRect();
    const reference = Math.max(1, Math.min(previewRect.width, previewRect.height));
    // Start from what the element actually renders so a drag on a border that
    // comes from another rule doesn't jump back to zero.
    const startBorder = effectiveBorder(editor, style);
    const startRadius = effectiveRadius(editor, style);

    const drag: DragState =
      kind === 'border'
        ? {
            pointerId: event.pointerId,
            kind: 'border',
            target: nextScope as Side,
            sides,
            corners: [],
            startX: event.clientX,
            startY: event.clientY,
            startPx: borderWidthToPx(startBorder[nextScope as Side].width),
            lastPx: 0,
            moved: false,
            startBorder: readBorder(style),
            startRadius: null,
            maxPx: 0,
          }
        : {
            pointerId: event.pointerId,
            kind: 'radius',
            target: nextScope as Corner,
            sides: [],
            corners,
            startX: event.clientX,
            startY: event.clientY,
            startPx: lengthToPx(startRadius[nextScope as Corner], reference),
            lastPx: 0,
            moved: false,
            startBorder: null,
            startRadius: readRadius(style),
            maxPx: 0,
          };

    drag.lastPx = drag.startPx;
    drag.maxPx =
      drag.kind === 'border'
        ? Math.max(64, Math.ceil(drag.startPx + 32))
        : Math.max(200, Math.ceil(drag.startPx + 100));

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== drag.pointerId) return;

      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;

      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        suppressClick = true;
        window.getSelection()?.removeAllRanges();
      }

      const next = clamp(
        Math.round(drag.startPx + dragDelta(drag.target, dx, dy)),
        0,
        drag.maxPx,
      );
      if (next === drag.lastPx) return;

      drag.lastPx = next;
      applyDragValue(drag, next, { avoidStore: true });
      refresh(true);
    };

    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== drag.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      finishDrag(drag, true);
      if (drag.moved) {
        window.setTimeout(() => {
          suppressClick = false;
        }, 0);
      }
    };

    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== drag.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      finishDrag(drag, false);
      suppressClick = false;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  box.addEventListener('pointerdown', startDrag);
  box.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-scope]');
    if (!target) return;

    if (suppressClick) {
      suppressClick = false;
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const next = target.dataset.scope as Scope;
    if (next === 'all') {
      borderScope = 'all';
      radiusScope = 'all';
    } else if (isSide(next)) {
      borderScope = next;
      activeTab = 'sides';
    } else {
      radiusScope = next;
      activeTab = 'corners';
    }

    refresh();
  });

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
      colorField.destroy();
    },
  };
}

export function borderBoxControls(editor: Editor) {
  editor.StyleManager.addType(BOX_TYPE, {
    create() {
      const widget = createBoxWidget(editor);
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

  // Replace the built-in border and border-radius composites with one box.
  // Custom inspector configs keep Border in its own sector; stock configs use
  // Decorations.
  const sectors = editor.StyleManager.getConfig('sectors') as StyleSectorConfig[] | undefined;
  const borderSector =
    sectors?.find((sector) => sector.id === 'border' || sector.name === 'Border') ??
    sectors?.find((sector) => sector.name === 'Decorations');

  if (borderSector?.properties) {
    const properties: unknown[] = [];

    borderSector.properties.forEach((property) => {
      if (property === 'border') {
        properties.push({
          type: BOX_TYPE,
          name: 'Border & radius',
          property: 'border',
          className: 'cubolt-box-property',
          full: true,
        });
      } else if (property !== 'border-radius') {
        properties.push(property);
      }
    });

    borderSector.properties = properties;
  }
}

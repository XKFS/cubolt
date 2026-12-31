import type { Editor } from 'grapesjs';
import { createNumberField } from './number-field';
import { GradientPicker, type GradientHandler } from './gradient-picker';
import {
  DEFAULT_GRADIENT_STOPS,
  GRADIENT_TYPES,
  LINEAR_DIRECTIONS,
  RADIAL_POSITIONS,
  angleFromPrelude,
  anglePrelude,
  applyGradientToBackground,
  defaultPrelude,
  directionFromPrelude,
  gradientTypeLabel,
  isLinear,
  isRadial,
  linearPrelude,
  normalizePrelude,
  parseBackgroundGradient,
  radialPositionFromPrelude,
  radialPrelude,
  radialShape,
  type GradientData,
  type GradientType,
} from './gradient';
import {
  computedStyleFor,
  selectedStyle,
  targetAppliesToSelection,
} from './style-utils';
import { ColorPickerPopup, pickerColorValue } from './color-picker';

/**
 * Gradient editor for the Decorations sector.
 *
 * The picker itself is Grapick's interaction model (see gradient-picker.ts),
 * but the value stored in the Style Manager is a normal `background-image`
 * declaration. Non-gradient layers, such as a background image URL, are kept
 * when the gradient is added or removed.
 */
const GRADIENT_CSS_TYPE = 'cubolt-gradient';
const GRADIENT_PROPERTY = 'background-image';

interface StyleSectorConfig {
  id?: string;
  name?: string;
  properties?: unknown[];
}

interface GradientPropertyDefinition {
  type: string;
  name: string;
  property: string;
  className: string;
  full: boolean;
}

const GRADIENT_PROPERTY_DEFINITION: GradientPropertyDefinition = {
  type: GRADIENT_CSS_TYPE,
  name: 'Gradient',
  property: GRADIENT_PROPERTY,
  className: 'cubolt-gradient-property',
  full: true,
};

const ARROWS: Record<string, string> = {
  'top-left': '↖',
  top: '↑',
  'top-right': '↗',
  right: '→',
  'bottom-right': '↘',
  bottom: '↓',
  'bottom-left': '↙',
  left: '←',
};

const refreshers = new WeakMap<HTMLElement, () => void>();
const cleanups = new WeakMap<HTMLElement, () => void>();

const defaultStops = () => DEFAULT_GRADIENT_STOPS.map((stop) => ({ ...stop }));

const keyFor = (gradient: GradientData | null) =>
  gradient
    ? `${gradient.type}|${gradient.prelude}|${gradient.stops
        .map((stop) => `${stop.color}@${stop.position}`)
        .join(';')}`
    : '';

/**
 * Read the gradient that is actually visible on the selected component.
 *
 * The authored declaration wins so tokens stay authored. A computed fallback
 * covers gradients inherited from a parent or declared with the `background`
 * shorthand, which the rule's `background-image` value does not contain.
 */
function readGradient(editor: Editor): GradientData | null {
  const style = selectedStyle(editor);
  const direct = parseBackgroundGradient(style[GRADIENT_PROPERTY] || '');
  if (direct) return direct;

  if (!targetAppliesToSelection(editor)) return null;

  const computed = computedStyleFor(editor)?.getPropertyValue(GRADIENT_PROPERTY).trim();
  return computed ? parseBackgroundGradient(computed) : null;
}

const PICKER_COLOR = /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([^)]*\)|[a-z]+)$/i;

/**
 * The picker only understands hex, rgb(a), hsl(a) and named colours. Stops may
 * hold `var(...)`, `color-mix(...)` or other modern syntax, which it cannot
 * display; fall back to black for those and keep the authored value intact.
 */
const safePickerColor = (color: string) => {
  const value = color.trim();
  if (!value || /^(?:var\(|currentcolor$)/i.test(value)) return '#000000';

  return PICKER_COLOR.test(value) ? value : '#000000';
};

function createGradientWidget(editor: Editor) {
  let current: GradientData | null = null;
  let lastKey = '';
  let refreshing = false;
  let applying = false;

  const root = document.createElement('div');
  root.className = 'cubolt-gradient';

  const bar = document.createElement('div');
  bar.className = 'cubolt-gradient__bar';
  root.appendChild(bar);

  const controls = document.createElement('div');
  controls.className = 'cubolt-gradient__controls';
  root.appendChild(controls);

  const createRow = (label: string, field: HTMLElement) => {
    const row = document.createElement('div');
    row.className = 'cubolt-gradient-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'cubolt-gradient-row__label';
    labelEl.textContent = label;

    const fieldEl = document.createElement('div');
    fieldEl.className = 'cubolt-gradient-row__field';
    fieldEl.appendChild(field);

    row.append(labelEl, fieldEl);
    return row;
  };

  const typeField = document.createElement('div');
  typeField.className = 'cubolt-gradient__field';
  const typeSelect = document.createElement('select');
  typeSelect.className = 'cubolt-gradient__select';
  typeSelect.setAttribute('aria-label', 'Gradient type');
  GRADIENT_TYPES.forEach((type) => {
    const option = document.createElement('option');
    option.value = type;
    option.textContent = gradientTypeLabel(type);
    typeSelect.appendChild(option);
  });
  typeField.appendChild(typeSelect);
  controls.appendChild(createRow('Type', typeField));

  const angleField = createNumberField({
    units: ['deg'],
    defaultUnit: 'deg',
    min: 0,
    max: 360,
    step: 1,
    placeholder: '180',
    label: 'Gradient angle',
  });
  const angleRow = createRow('Angle', angleField.el);
  controls.appendChild(angleRow);

  const directionGroup = document.createElement('div');
  directionGroup.className = 'cubolt-gradient__directions';
  directionGroup.setAttribute('role', 'group');
  directionGroup.setAttribute('aria-label', 'Gradient direction');

  const directionButtons = new Map<string, HTMLButtonElement>();
  LINEAR_DIRECTIONS.forEach((direction) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cubolt-gradient__direction';
    button.dataset.direction = direction.id;
    button.textContent = ARROWS[direction.id] ?? direction.label;
    button.title = `To ${direction.label.toLowerCase()}`;
    button.setAttribute('aria-label', `To ${direction.label.toLowerCase()}`);
    button.setAttribute('aria-pressed', 'false');
    directionGroup.appendChild(button);
    directionButtons.set(direction.id, button);
  });
  const directionRow = createRow('Direction', directionGroup);
  controls.appendChild(directionRow);

  const positionGroup = document.createElement('div');
  positionGroup.className = 'cubolt-gradient__positions';
  positionGroup.setAttribute('role', 'group');
  positionGroup.setAttribute('aria-label', 'Gradient position');

  const positionButtons = new Map<string, HTMLButtonElement>();
  RADIAL_POSITIONS.forEach((position) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cubolt-gradient__position';
    button.dataset.position = position.id;
    button.title = `At ${position.label.toLowerCase()}`;
    button.setAttribute('aria-label', `At ${position.label.toLowerCase()}`);
    button.setAttribute('aria-pressed', 'false');
    positionGroup.appendChild(button);
    positionButtons.set(position.id, button);
  });
  const positionRow = createRow('Position', positionGroup);
  controls.appendChild(positionRow);

  const footer = document.createElement('div');
  footer.className = 'cubolt-gradient__footer';

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'cubolt-gradient__remove';
  removeButton.textContent = 'Remove gradient';
  footer.appendChild(removeButton);

  const hint = document.createElement('p');
  hint.className = 'cubolt-gradient__hint';
  hint.textContent = 'Click the bar to add a stop. Drag a stop to move it.';
  footer.appendChild(hint);

  root.appendChild(footer);

  const attachColorPicker = (handler: GradientHandler) => {
    const wrap = handler.el.querySelector<HTMLElement>('[data-toggle="handler-color-wrap"]');
    if (!wrap) return;

    wrap.style.backgroundColor = handler.getColor();
    wrap.setAttribute('role', 'button');
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('aria-label', 'Change stop colour');
    wrap.title = 'Change stop colour';

    let disposed = false;

    const openPicker = () => {
      let changed = false;
      let color = safePickerColor(handler.getColor());

      ColorPickerPopup.toggle({
        anchor: wrap,
        color,
        onChange: (next) => {
          changed = true;
          color = pickerColorValue(next);
          handler.setColor(color, false);
        },
        onClose: () => {
          if (disposed || !changed) return;
          handler.setColor(color, true);
        },
      });
    };

    wrap.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openPicker();
    });

    wrap.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;

      event.preventDefault();
      event.stopPropagation();
      openPicker();
    });

    return () => {
      disposed = true;
      ColorPickerPopup.close();
    };
  };

  const commit = (partial: boolean) => {
    const raw = selectedStyle(editor)[GRADIENT_PROPERTY] || '';
    let next = applyGradientToBackground(raw, current);

    if (!current && !next) {
      // Only suppress a gradient that comes from elsewhere. If this rule held
      // the gradient, removing the declaration is already enough and keeps the
      // exported CSS clean.
      const direct = parseBackgroundGradient(raw);
      if (!direct && readGradient(editor)) next = 'none';
    }

    applying = true;
    try {
      editor.StyleManager.addStyleTargets(
        { [GRADIENT_PROPERTY]: next },
        partial ? { avoidStore: true } : {},
      );
    } finally {
      applying = false;
    }

    lastKey = keyFor(current);
  };

  const showStops = () => {
    refreshing = true;
    try {
      picker.setHandlers(current?.stops ?? []);
    } finally {
      refreshing = false;
    }
  };

  const syncControls = () => {
    const type = current?.type ?? (typeSelect.value as GradientType) ?? 'linear';
    const linear = isLinear(type);

    typeSelect.value = type;
    angleRow.hidden = !linear;
    directionRow.hidden = !linear;
    positionRow.hidden = linear;

    emptyButton.hidden = Boolean(current);
    removeButton.hidden = !current;
    hint.hidden = !current;
    root.classList.toggle('is-empty', !current);

    const angle = current ? angleFromPrelude(current.prelude) : null;
    angleField.setValue(angle == null ? '' : `${Math.round(angle * 100) / 100}deg`, false, true);

    const direction = current ? directionFromPrelude(current.prelude) : null;
    directionButtons.forEach((button, id) => {
      const active = id === direction;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const position = current ? radialPositionFromPrelude(current.prelude) : null;
    positionButtons.forEach((button, id) => {
      const active = id === position;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  };

  const picker = new GradientPicker({
    el: bar,
    emptyColor: '#ff6a00',
    colorPicker: attachColorPicker,
    onChange: (complete) => {
      if (refreshing || !current) return;

      current.stops = picker.getStops();

      if (!current.stops.length) {
        current = null;
        syncControls();
        commit(false);
        return;
      }

      commit(!complete);
    },
  });

  const emptyButton = document.createElement('button');
  emptyButton.type = 'button';
  emptyButton.className = 'cubolt-gradient__empty';
  emptyButton.textContent = 'Add gradient';
  emptyButton.title = 'Add a gradient background';
  bar.appendChild(emptyButton);

  const refresh = (force = false) => {
    if (applying && !force) return;

    const parsed = readGradient(editor);
    const key = keyFor(parsed);

    if (!force && key === lastKey) {
      syncControls();
      return;
    }

    lastKey = key;
    current = parsed
      ? {
          type: parsed.type,
          prelude: parsed.prelude,
          stops: parsed.stops.map((stop) => ({ ...stop })),
        }
      : null;

    showStops();
    syncControls();
  };

  typeSelect.addEventListener('change', () => {
    const type = typeSelect.value as GradientType;
    const hadGradient = Boolean(current);

    if (!current) {
      current = { type, prelude: defaultPrelude(type), stops: defaultStops() };
    } else {
      current.prelude = normalizePrelude(type, current.prelude);
      current.type = type;
    }

    if (!hadGradient) showStops();
    syncControls();
    commit(false);
  });

  const ensureLinear = () => {
    if (!current) {
      current = { type: 'linear', prelude: defaultPrelude('linear'), stops: defaultStops() };
      showStops();
      return current;
    }

    if (!isLinear(current.type)) {
      current.type = 'linear';
      current.prelude = defaultPrelude('linear');
    }

    return current;
  };

  const ensureRadial = () => {
    if (!current) {
      current = { type: 'radial', prelude: defaultPrelude('radial'), stops: defaultStops() };
      showStops();
      return current;
    }

    if (!isRadial(current.type)) {
      current.type = 'radial';
      current.prelude = defaultPrelude('radial');
    }

    return current;
  };

  const changeAngle = (value: string, partial: boolean) => {
    const gradient = ensureLinear();
    gradient.prelude = anglePrelude(value);
    syncControls();
    commit(partial);
  };

  angleField.onPreview = (value) => changeAngle(value, true);
  angleField.onCommit = (value) => changeAngle(value, false);

  directionButtons.forEach((button, id) => {
    button.addEventListener('click', () => {
      const gradient = ensureLinear();
      gradient.prelude = linearPrelude(id);
      syncControls();
      commit(false);
    });
  });

  positionButtons.forEach((button, id) => {
    button.addEventListener('click', () => {
      const gradient = ensureRadial();
      gradient.prelude = radialPrelude(id, radialShape(gradient.prelude));
      syncControls();
      commit(false);
    });
  });

  emptyButton.addEventListener('click', () => {
    const type = typeSelect.value as GradientType;
    current = { type, prelude: defaultPrelude(type), stops: defaultStops() };
    showStops();
    syncControls();
    commit(false);
  });

  removeButton.addEventListener('click', () => {
    current = null;
    showStops();
    syncControls();
    commit(false);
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
      picker.destroy();
    },
  };
}

export function gradientControls(editor: Editor) {
  editor.StyleManager.addType(GRADIENT_CSS_TYPE, {
    create() {
      const widget = createGradientWidget(editor);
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

  // Add the gradient row next to the background colour. The built-in
  // `background` stack remains available for image URLs and repetition.
  // Custom inspector configs use a dedicated Background sector; stock configs
  // keep it in Decorations.
  const sectors = editor.StyleManager.getConfig('sectors') as StyleSectorConfig[] | undefined;
  const backgroundSector =
    sectors?.find((sector) => sector.id === 'background' || sector.name === 'Background') ??
    sectors?.find((sector) => sector.name === 'Decorations');

  if (!backgroundSector?.properties) return;

  const properties: unknown[] = [];
  let inserted = false;

  backgroundSector.properties.forEach((property) => {
    properties.push(property);

    if (!inserted && property === 'background-color') {
      properties.push(GRADIENT_PROPERTY_DEFINITION);
      inserted = true;
    }
  });

  if (!inserted) properties.push(GRADIENT_PROPERTY_DEFINITION);
  backgroundSector.properties = properties;
}

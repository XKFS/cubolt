import { splitUnit } from './style-utils';

/**
 * Number input that reuses GrapesJS's own field markup and stylesheet:
 * `.gjs-field` + `.gjs-input-holder` + `.gjs-field-units` + `.gjs-field-arrows`.
 *
 * Keeping the stock classes means the control looks and behaves like every
 * other numeric style input in the editor (rounded box, unit option, arrows,
 * drag-to-adjust) without restyling anything.
 */
export interface NumberField {
  el: HTMLElement;
  input: HTMLInputElement;
  unit: HTMLSelectElement;
  setValue: (value: string, mixed?: boolean, force?: boolean) => void;
  getValue: () => string;
  /** Called continuously while dragging the arrows. */
  onPreview: (value: string) => void;
  /** Called for a committed change (typing, arrows, unit). */
  onCommit: (value: string) => void;
}

interface NumberFieldOptions {
  units: string[];
  defaultUnit: string;
  min: number;
  max: number;
  step?: number;
  placeholder?: string;
  label?: string;
}

const NUMERIC = /^-?(?:\d+\.?\d*|\.\d+)$/;
const HAS_UNIT = /[a-z%]$/i;

function ensureOption(select: HTMLSelectElement, value: string) {
  if ([...select.options].some((option) => option.value === value)) return;

  const option = document.createElement('option');
  option.value = value;
  option.textContent = value;
  select.appendChild(option);
}

const format = (value: number) => String(Math.round(value * 100) / 100);

export function createNumberField(options: NumberFieldOptions): NumberField {
  const { units, defaultUnit, min, max, step = 1 } = options;

  const el = document.createElement('div');
  el.className = 'gjs-field gjs-field-integer cubolt-number-field';

  const holder = document.createElement('span');
  holder.className = 'gjs-input-holder';

  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.autocomplete = 'off';
  input.placeholder = options.placeholder ?? '';
  input.title = 'Drag the arrows to adjust, or type a value';
  if (options.label) input.setAttribute('aria-label', options.label);
  holder.appendChild(input);

  const unitsEl = document.createElement('span');
  unitsEl.className = 'gjs-field-units';

  const unit = document.createElement('select');
  unit.className = 'gjs-input-unit';
  unit.setAttribute('aria-label', 'Unit');
  unit.innerHTML = `<option value="" disabled hidden>-</option>${units
    .map((value) => `<option value="${value}">${value}</option>`)
    .join('')}`;
  unit.value = defaultUnit;

  unitsEl.appendChild(unit);

  const arrows = document.createElement('div');
  arrows.className = 'gjs-field-arrows';
  arrows.setAttribute('data-arrows', '');
  arrows.title = 'Drag to adjust';

  const up = document.createElement('div');
  up.className = 'gjs-field-arrow-u';
  up.setAttribute('data-arrow-up', '');

  const down = document.createElement('div');
  down.className = 'gjs-field-arrow-d';
  down.setAttribute('data-arrow-down', '');

  arrows.append(up, down);
  el.append(holder, unitsEl, arrows);

  const field: NumberField = {
    el,
    input,
    unit,
    setValue: () => {},
    getValue: () => '',
    onPreview: () => {},
    onCommit: () => {},
  };

  const clamp = (value: number) => Math.min(max, Math.max(min, value));

  const currentUnit = () => unit.value || '';

  const currentNumber = () => {
    const { number } = splitUnit(input.value.trim());
    return Number(number);
  };

  const valueWithUnit = (value: number) => {
    const number = format(value);
    const current = currentUnit();
    if (current) return `${number}${current}`;
    return number === '0' ? '0' : `${number}${defaultUnit}`;
  };

  const setNumeric = (value: number, preview: boolean) => {
    const next = clamp(value);
    input.value = format(next);
    const result = valueWithUnit(next);
    if (preview) field.onPreview(result);
    else field.onCommit(result);
    return next;
  };

  const stepBy = (direction: number) => {
    const start = currentNumber();
    setNumeric((Number.isFinite(start) ? start : 0) + direction * step, false);
  };

  let suppressClick = false;

  up.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    stepBy(1);
  });

  down.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    stepBy(-1);
  });

  input.addEventListener('change', () => {
    const value = field.getValue();
    const { number } = splitUnit(value);
    const numeric = Number(number);

    if (Number.isFinite(numeric) && numeric !== clamp(numeric)) {
      input.value = format(clamp(numeric));
      field.onCommit(valueWithUnit(clamp(numeric)));
      return;
    }

    field.onCommit(value);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      stepBy(1);
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      stepBy(-1);
    }
  });

  unit.addEventListener('change', () => field.onCommit(field.getValue()));

  arrows.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();

    const startY = event.clientY;
    const start = currentNumber();
    const base = Number.isFinite(start) ? start : 0;
    let moved = false;
    let lastValue = base;
    let lastString = valueWithUnit(base);

    const onMove = (move: PointerEvent) => {
      const delta = startY - move.clientY;
      if (!moved && Math.abs(delta) < 3) return;

      moved = true;
      const multiplier = move.shiftKey ? 10 : move.altKey ? 0.1 : 1;
      const next = clamp(base + delta * step * multiplier);
      if (next === lastValue) return;

      lastValue = next;
      lastString = valueWithUnit(next);
      input.value = format(next);
      field.onPreview(lastString);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      if (!moved) return;

      // Don't let the click that follows a drag step the value again.
      suppressClick = true;
      field.onCommit(lastString);
      window.setTimeout(() => {
        suppressClick = false;
      }, 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  });

  field.setValue = (value, mixed = false, force = false) => {
    const { number, unit: parsedUnit } = splitUnit(value);

    if (force || document.activeElement !== input) {
      input.value = number;
      input.placeholder = mixed ? 'Mixed' : options.placeholder ?? '';
    }

    if (force || document.activeElement !== unit) {
      if (parsedUnit) {
        ensureOption(unit, parsedUnit);
        unit.value = parsedUnit;
      } else {
        unit.value = NUMERIC.test(number) || !number ? defaultUnit : '';
      }
    }
  };

  field.getValue = () => {
    const raw = input.value.trim();
    if (!raw) return '';
    if (HAS_UNIT.test(raw)) return raw;

    const current = currentUnit();
    return current ? `${raw}${current}` : `${raw}${defaultUnit}`;
  };

  return field;
}

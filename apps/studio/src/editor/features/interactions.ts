import { ColorPickerPopup, pickerColorValue } from '../color-picker';
import { NUMERIC } from './api';
import type { FeatureApi } from './api';

/**
 * Delegated field behaviour for the feature panels.
 *
 * The prototype's core handled typing, units and stepper clicks on
 * `[data-style-input]` / `[data-unit-for]` / `[data-step-prop]`. The real
 * editor needs the same contract, plus drag-to-adjust on numeric fields and the
 * studio colour picker in place of the browser's native colour dialog.
 */

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const format = (value: number) => String(Math.round(value * 100) / 100);

const unitFor = (input: HTMLElement, prop: string) => {
  const field = input.closest('.gjs-field');
  const select = field?.querySelector<HTMLSelectElement>(`[data-unit-for="${prop}"]`);
  return select?.value || input.dataset.defaultUnit || '';
};

// Unit selects include `auto` / `none` for size-like properties, which are
// values on their own rather than units to append to a number.
const FLEXIBLE_UNITS = new Set(['auto', 'none']);
const unitSelectFor = (input: HTMLElement, prop: string) =>
  input.closest('.gjs-field')?.querySelector<HTMLSelectElement>(`[data-unit-for="${prop}"]`) || null;
const fallbackUnit = (input: HTMLElement, prop: string) => {
  const select = unitSelectFor(input, prop);
  if (select) {
    const first = [...select.options].find(
      (option) => option.value && !FLEXIBLE_UNITS.has(option.value),
    );
    return first?.value || '';
  }
  return input.hasAttribute('data-default-unit') ? input.dataset.defaultUnit || '' : '';
};

const withUnit = (raw: string, input: HTMLElement, prop: string) => {
  const value = raw.trim();
  if (!value || !NUMERIC.test(value)) return value;
  let unit = unitFor(input, prop);
  if (!unit || FLEXIBLE_UNITS.has(unit)) unit = fallbackUnit(input, prop);
  const select = unitSelectFor(input, prop);
  if (select && FLEXIBLE_UNITS.has(select.value)) select.value = unit;
  return unit ? `${value}${unit}` : value;
};

/** Tell feature scripts the value changed without re-committing it. */
const emitScrub = (input: HTMLElement, type: 'input' | 'change') => {
  const event = new Event(type, { bubbles: true });
  (event as Event & { __cuboltScrub?: boolean }).__cuboltScrub = true;
  input.dispatchEvent(event);
};

export function bindFeatureInteractions(api: FeatureApi) {
  const panel = document.querySelector<HTMLElement>('.design-panel');
  if (!panel) return;

  let suppressClick: HTMLElement | null = null;

  /* ------------------------------------------------------------------ *
   * Typing / selecting values
   * ------------------------------------------------------------------ */

  const commitField = (
    field: HTMLInputElement | HTMLSelectElement,
    opts: Record<string, unknown> = {},
  ) => {
    const prop = field.dataset.styleInput;
    if (!prop) return;

    api.setStyle(prop, withUnit(field.value, field, prop), opts);

    if (field.hasAttribute('data-range')) {
      const number = field
        .closest('.cubolt-range')
        ?.querySelector<HTMLInputElement>('[data-range-number]');
      if (number) number.value = field.value;
    }

    if (field.hasAttribute('data-range-number')) {
      const range = field
        .closest('.cubolt-range')
        ?.querySelector<HTMLInputElement>('[data-range]');
      const numeric = Number.parseFloat(field.value);
      if (range && Number.isFinite(numeric)) {
        const min = Number.parseFloat(range.min);
        const max = Number.parseFloat(range.max);
        range.value = String(clamp(numeric, Number.isFinite(min) ? min : 0, Number.isFinite(max) ? max : 1));
      }
    }

    api.syncRows();
  };

  panel.addEventListener('input', (event) => {
    if ((event as Event & { __cuboltScrub?: boolean }).__cuboltScrub) return;

    const target = event.target as HTMLElement;
    const picker = target.closest<HTMLInputElement>('input[data-style-color]');
    if (picker) {
      api.setStyle(picker.dataset.styleColor || '', picker.value, { avoidStore: true });
      api.syncRows();
      return;
    }

    const field = target.closest<HTMLInputElement | HTMLSelectElement>('[data-style-input]');
    // Selects commit once; some widgets rebuild on `input`, which detaches the
    // original select before its `change` event can reach us, so this write is
    // the one that has to land in history.
    if (field) commitField(field, field.tagName === 'SELECT' ? {} : { avoidStore: true });
  });

  // Capture phase: GrapesJS property views stop propagation of `change` (and
  // return early for custom types), so a bubble listener would never see unit
  // or select commits.
  panel.addEventListener(
    'change',
    (event) => {
      const target = event.target as HTMLElement;

      const unit = target.closest<HTMLSelectElement>('[data-unit-for]');
      if (unit) {
        const prop = unit.dataset.unitFor;
        const input = unit
          .closest('.gjs-field')
          ?.querySelector<HTMLInputElement>(`[data-style-input="${prop}"]`);
        if (prop && input) {
          const raw = input.value.trim();
          if (FLEXIBLE_UNITS.has(unit.value)) {
            input.value = unit.value;
            api.setStyle(prop, unit.value);
          } else if (NUMERIC.test(raw)) {
            api.setStyle(prop, `${raw}${unit.value}`);
          } else if (FLEXIBLE_UNITS.has(raw.toLowerCase())) {
            input.value = '0';
            api.setStyle(prop, `0${unit.value}`);
          }
        }
        api.syncRows();
        return;
      }

      if ((event as Event & { __cuboltScrub?: boolean }).__cuboltScrub) return;

      const picker = target.closest<HTMLInputElement>('input[data-style-color]');
      if (picker) {
        api.setStyle(picker.dataset.styleColor || '', picker.value);
        api.syncRows();
        return;
      }

      const field = target.closest<HTMLInputElement | HTMLSelectElement>('[data-style-input]');
      if (field) commitField(field);
    },
    true,
  );

  /* ------------------------------------------------------------------ *
   * Stepper buttons
   * ------------------------------------------------------------------ */

  const stepFor = (
    button: HTMLElement,
    direction = 1,
  ): { prop: string; input: HTMLInputElement; step: number } | null => {
    const prop = button.dataset.stepProp;
    if (!prop) return null;
    const field = button.closest('.gjs-field');
    const input = field?.querySelector<HTMLInputElement>(`[data-style-input="${prop}"]`);
    if (!input) return null;
    return { prop, input, step: Number(button.dataset.step || 1) * direction };
  };

  const numericUnit = (input: HTMLInputElement, prop: string) => {
    const unit = unitFor(input, prop);
    if (unit && !FLEXIBLE_UNITS.has(unit)) return unit;
    const fallback = fallbackUnit(input, prop);
    const select = unitSelectFor(input, prop);
    if (select && FLEXIBLE_UNITS.has(select.value)) select.value = fallback;
    return fallback;
  };

  const setNumeric = (input: HTMLInputElement, prop: string, value: number, opts?: Record<string, unknown>) => {
    input.value = format(value);
    const unit = numericUnit(input, prop);
    api.setStyle(prop, `${format(value)}${unit}`, opts);
  };

  panel.addEventListener('click', (event) => {
    if (suppressClick) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick = null;
      return;
    }

    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-step-prop]');
    if (!button) return;
    const target = stepFor(button);
    if (!target) return;

    event.preventDefault();
    target.input.focus({ preventScroll: true });

    const min = Number.parseFloat(button.dataset.min ?? '-9999');
    const max = Number.parseFloat(button.dataset.max ?? '9999');
    const current = Number.parseFloat(target.input.value);
    const stepped = (Number.isFinite(current) ? current : 0) + target.step;
    const next = clamp(Math.round(stepped * 10000) / 10000, min, max);

    setNumeric(target.input, target.prop, next);
    emitScrub(target.input, 'input');
  });

  /* ------------------------------------------------------------------ *
   * Drag a numeric field horizontally, or its stepper vertically
   * ------------------------------------------------------------------ */

  const draggableNumber = (input: HTMLInputElement) =>
    input.inputMode === 'decimal' ||
    input.inputMode === 'numeric' ||
    Boolean(input.dataset.defaultUnit);

  const startValueDrag = (
    event: PointerEvent,
    input: HTMLInputElement,
    prop: string,
    axis: 'x' | 'y',
  ) => {
    const numericOnly = input.inputMode === 'numeric';
    const start = Number.parseFloat(input.value);
    const base = Number.isFinite(start) ? start : 0;
    const startPosition = axis === 'x' ? event.clientX : event.clientY;

    let moved = false;
    let last = base;
    let lastString = input.value;

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;

      const delta = axis === 'x' ? moveEvent.clientX - startPosition : startPosition - moveEvent.clientY;
      if (!moved && Math.abs(delta) < 3) return;

      if (!moved) {
        moved = true;
        document.body.classList.add('is-scrubbing');
        document.body.style.cursor = axis === 'x' ? 'ew-resize' : 'ns-resize';
        window.getSelection()?.removeAllRanges();
        if (document.activeElement === input) input.blur();
      }

      if (moveEvent.cancelable) moveEvent.preventDefault();

      const multiplier = moveEvent.shiftKey ? 10 : moveEvent.altKey ? 0.1 : 1;
      let next = clamp(Math.round((base + delta * multiplier) * 10000) / 10000, -9999, 9999);
      if (numericOnly) next = Math.round(next);
      if (next === last) return;

      last = next;
      lastString = `${format(next)}${numericUnit(input, prop)}`;
      input.value = format(next);
      api.setStyle(prop, lastString, { avoidStore: true });
      emitScrub(input, 'input');
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-scrubbing');
      document.body.style.cursor = '';

      if (!moved) return;

      api.setStyle(prop, lastString);
      emitScrub(input, 'input');
      emitScrub(input, 'change');

      suppressClick = input;
      window.setTimeout(() => {
        if (suppressClick === input) suppressClick = null;
      }, 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  panel.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;

    const input = target.closest<HTMLInputElement>('input[data-style-input]');
    if (input && input.type !== 'range' && draggableNumber(input)) {
      startValueDrag(event, input, input.dataset.styleInput || '', 'x');
      return;
    }

    const step = target.closest<HTMLElement>('[data-step-prop]');
    if (!step) return;
    const targetStep = stepFor(step);
    if (!targetStep) return;
    startValueDrag(event, targetStep.input, targetStep.prop, 'y');
  });

  /* ------------------------------------------------------------------ *
   * Studio colour picker for feature swatches
   * ------------------------------------------------------------------ */

  panel.addEventListener(
    'click',
    (event) => {
      // A drag on a numeric field ends with a click on that field; leave it alone.
      if (suppressClick) return;

      const input = (event.target as HTMLElement).closest<HTMLInputElement>(
        'input[data-style-color]',
      );
      if (!input) return;

      event.preventDefault();
      event.stopPropagation();

      const prop = input.dataset.styleColor || '';
      if (!prop) return;

      const swatch =
        input.closest<HTMLElement>('.cubolt-color__swatch') ||
        input.closest<HTMLElement>('.cubolt-color') ||
        input;
      const text = input
        .closest('.cubolt-color')
        ?.querySelector<HTMLInputElement>('[data-color-text]');

      let changed = false;
      let last = api.getValue(prop, input.value);

      ColorPickerPopup.toggle({
        anchor: swatch,
        color: input.value || '#000000',
        onChange: (color) => {
          changed = true;
          const value = pickerColorValue(color);
          last = value;
          if (text) text.value = value;
          input.value = color.hex;
          api.setStyle(prop, value, { avoidStore: true });
          api.syncRows();
        },
        onClose: () => {
          if (!changed) return;
          changed = false;
          api.setStyle(prop, last);
          api.syncRows();
        },
      });
    },
    true,
  );
}

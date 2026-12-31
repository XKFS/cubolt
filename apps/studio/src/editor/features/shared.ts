// @ts-nocheck
/*
 * Helpers shared by the feature scripts (layout, typography, spacing, gradient).
 *
 * installRightPaneFeatures() imports this first. It exposes one global,
 * window.CuboltShared, and keeps no state of its own.
 */
(() => {
  const api = window.CuboltProto;
  // The pure helpers below work without the editor API; the ones that read or
  // write styles (createStyleReader) need it and are only called when it exists.

  /* ------------------------------------------------------------------ *
   * Strings and numbers
   * ------------------------------------------------------------------ */

  const esc = (value) =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  const isNumber = (token) => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token);

  // Split on whitespace outside parentheses: "calc(1px + 2px) 3px" is two tokens.
  const splitTokens = (value) => {
    const tokens = [];
    let depth = 0;
    let current = '';
    for (const char of String(value ?? '').trim()) {
      if (char === '(') depth += 1;
      if (char === ')') depth = Math.max(0, depth - 1);
      if (/\s/.test(char) && depth === 0) {
        if (current) tokens.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    if (current) tokens.push(current);
    return tokens;
  };

  // Split on commas outside parentheses: "1px 1px red, 2px 2px rgba(0, 0, 0, 0.5)".
  const splitList = (value) => {
    const items = [];
    let depth = 0;
    let current = '';
    for (const char of String(value ?? '')) {
      if (char === '(') depth += 1;
      if (char === ')') depth = Math.max(0, depth - 1);
      if (char === ',' && depth === 0) {
        items.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    if (current.trim()) items.push(current.trim());
    return items;
  };

  // "12.5px" -> { number: '12.5', unit: 'px' }. Anything else keeps the whole text.
  const splitValue = (raw, fallbackUnit) => {
    const value = String(raw ?? '').trim();
    const match = value.match(/^(-?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/i);
    return match
      ? { number: match[1], unit: match[2] || fallbackUnit }
      : { number: value, unit: fallbackUnit };
  };

  const REM = 16;

  const round = (value, decimals = 0) => {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
  };

  // Any CSS length to px, or the fallback when it is not a plain length.
  // fontSize is what em and % are relative to.
  const toPx = (value, fontSize = REM, fallback = null) => {
    const match = String(value ?? '')
      .trim()
      .match(/^(-?(?:\d+\.?\d*|\.\d+))(px|em|rem|%|pt|ex|ch|vw|vh)?$/i);
    if (!match) return fallback;
    const number = Number.parseFloat(match[1]);
    const unit = (match[2] || 'px').toLowerCase();
    const factors = { px: 1, em: fontSize, rem: REM, '%': fontSize / 100, pt: 96 / 72, ex: fontSize / 2, ch: fontSize / 2 };
    if (unit === 'vw') return (number * (globalThis.innerWidth || 1280)) / 100;
    if (unit === 'vh') return (number * (globalThis.innerHeight || 800)) / 100;
    return number * factors[unit];
  };

  /* ------------------------------------------------------------------ *
   * Colour
   * ------------------------------------------------------------------ */

  // #rgb, #rrggbb and rgb()/rgba() to #rrggbb; anything else gives the fallback.
  const toHex = (color, fallback = '#000000') => {
    const value = String(color || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(value)) {
      return `#${value
        .slice(1)
        .split('')
        .map((char) => char + char)
        .join('')}`.toLowerCase();
    }
    const rgb = value.match(/^rgba?\(([^)]+)\)$/i);
    if (rgb) {
      const parts = rgb[1].split(/[,\s/]+/).map(Number.parseFloat);
      if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
        return `#${parts
          .slice(0, 3)
          .map((part) => clamp(Math.round(part), 0, 255).toString(16).padStart(2, '0'))
          .join('')}`;
      }
    }
    return fallback;
  };

  // 0 (black) to 1 (white); null when the colour is not something we can read.
  const luminance = (color) => {
    const hex = toHex(color, '');
    if (!hex) return null;
    const [r, g, b] = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  /* ------------------------------------------------------------------ *
   * Reading values: own declaration -> shorthand -> computed style
   *
   *   shorthands: { shorthandName: [longhand, ...] }
   *   expand:     (shorthandName, value) => { longhand: value } | null
   *   defaults:   used when the browser gives no computed value
   *
   * Also registers the normaliser that keeps shorthands and longhands from
   * fighting: writing a longhand splits any shorthand that also sets it, and
   * writing a shorthand drops its longhands.
   * ------------------------------------------------------------------ */

  const createStyleReader = ({ shorthands, expand, defaults = {} }) => {
    // The card's id is editable (a trait), so find it by class instead.
    const computedValue = (prop) => {
      // In the real editor the selected element is the sample, not the prototype's card.
      const computed = api.computedValue ? api.computedValue(prop) : '';
      return computed || defaults[prop] || '';
    };

    const fromShorthand = (prop) => {
      for (const [shorthand, longhands] of Object.entries(shorthands)) {
        if (!longhands.includes(prop) || !api.hasValue(shorthand)) continue;
        const expanded = expand(shorthand, api.getValue(shorthand, ''));
        if (expanded && expanded[prop] !== undefined) return expanded[prop];
      }
      return '';
    };

    // source: 'set' (own declaration), 'shorthand', or 'computed' (inferred).
    const read = (prop) => {
      if (api.hasValue(prop)) return { value: api.getValue(prop, ''), source: 'set' };
      const derived = fromShorthand(prop);
      if (derived) return { value: derived, source: 'shorthand' };
      return { value: computedValue(prop), source: 'computed' };
    };

    // Text a field should show: nothing for inferred values, they become placeholders.
    const fieldValue = (prop) => {
      const { value, source } = read(prop);
      return source === 'computed' ? '' : value;
    };

    const withShorthands = (props) => {
      const covering = Object.entries(shorthands)
        .filter(([, longhands]) => longhands.some((longhand) => props.includes(longhand)))
        .map(([shorthand]) => shorthand);
      return [...new Set([...props, ...covering])];
    };

    api.registerNormalizer((prop, rule, value) => {
      if (shorthands[prop]) {
        if (value !== '' && value != null) shorthands[prop].forEach((longhand) => delete rule[longhand]);
        return;
      }

      Object.entries(shorthands).forEach(([shorthand, longhands]) => {
        if (!longhands.includes(prop) || !rule[shorthand]) return;
        const expanded = expand(shorthand, rule[shorthand]);
        if (!expanded) return;
        delete rule[shorthand];
        Object.entries(expanded).forEach(([longhand, longValue]) => {
          if (!(longhand in rule)) rule[longhand] = longValue;
        });
      });
    });

    return { read, fieldValue, fromShorthand, withShorthands, computedValue };
  };

  /* ------------------------------------------------------------------ *
   * Numeric field (same markup as the core one, so core handles typing,
   * unit changes and the stepper arrows)
   * ------------------------------------------------------------------ */

  const SPIN_UP =
    '<svg viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M1.4 5.2 4 2.6l2.6 2.6"/></svg>';
  const SPIN_DOWN =
    '<svg viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M1.4 2.8 4 5.4l2.6-2.6"/></svg>';

  // units: ['px', 'em']. An empty string is a unitless number and shows as a dash.
  const unitField = (prop, units, { placeholder = '0', shown = '', step = 1 } = {}) => {
    const rawShown = String(shown ?? '').trim();
    const lowerShown = rawShown.toLowerCase();
    // "auto" / "none" are whole values, not numbers with a unit.
    const valueOnly = rawShown !== '' && units.includes(lowerShown) && !/^-?(?:\d+\.?\d*|\.\d+)/.test(lowerShown);
    const { number, unit } = valueOnly ? { number: rawShown, unit: lowerShown } : splitValue(shown, units[0]);
    const items = units.includes(unit) ? units : [unit, ...units];
    const options = items
      .map(
        (item) =>
          `<option value="${esc(item)}"${item === unit ? ' selected' : ''}>${esc(item || '–')}</option>`,
      )
      .join('');
    const stepButton = (amount, title, icon) =>
      `<button type="button" tabindex="-1" data-step-prop="${esc(prop)}" data-step="${amount}" data-min="-9999" data-max="9999" title="${title}">${icon}</button>`;

    return `<div class="gjs-field cubolt-field">
      <input data-style-input="${esc(prop)}" value="${esc(number)}" placeholder="${esc(
        placeholder,
      )}" inputmode="decimal" spellcheck="false" aria-label="${esc(prop)}" />
      <select class="cubolt-field__unit" data-unit-for="${esc(prop)}" aria-label="${esc(prop)} unit">${options}</select>
      <span class="cubolt-field__spin" aria-hidden="true">${stepButton(step, 'Increase', SPIN_UP)}${stepButton(-step, 'Decrease', SPIN_DOWN)}</span>
    </div>`;
  };

  /* ------------------------------------------------------------------ *
   * Dragging
   * ------------------------------------------------------------------ */

  // Follows the pointer from a pointerdown until release. onMove gets the
  // distance from where the drag started; onEnd runs once on release.
  const trackDrag = (event, { onMove, onEnd, cursor = '' }) => {
    const start = { x: event.clientX, y: event.clientY };

    const move = (moveEvent) =>
      onMove({
        dx: moveEvent.clientX - start.x,
        dy: moveEvent.clientY - start.y,
        shiftKey: moveEvent.shiftKey,
        event: moveEvent,
      });

    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-scrubbing');
      document.body.style.cursor = '';
      onEnd?.();
    };

    document.body.classList.add('is-scrubbing');
    if (cursor) document.body.style.cursor = cursor;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const shared = {
    REM,
    round,
    toPx,
    esc,
    clamp,
    isNumber,
    splitTokens,
    splitList,
    splitValue,
    toHex,
    luminance,
    createStyleReader,
    unitField,
    trackDrag,
  };

  window.CuboltShared = shared;
  if (typeof module !== 'undefined') module.exports = shared;
})();

export {};
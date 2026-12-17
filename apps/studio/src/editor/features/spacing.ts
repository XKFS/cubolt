// @ts-nocheck
/*
 * Feature: Spacing (margin and padding) widget.
 *
 * Replaces the two plain Margin and Padding boxes in Dimension with one widget that
 * follows the Border widget's pattern: a picture on top, labelled rows underneath.
 *
 *   The picture   two nested rings, margin around padding, with one value pill on each
 *                 edge. Drag a pill to scrub it, outward grows it. Click one to select
 *                 it; its input is right below. The ring's border shows how its sides
 *                 are linked: solid when they move together, dashed when each side is on
 *                 its own. The box in the middle is the Center button: it sets the left
 *                 and right margin to auto, and clears them when pressed again.
 *   Scope         the row of buttons under the picture chooses which sides the input
 *                 edits, exactly like the Border widget's side buttons: All sides, Top
 *                 and bottom, Left and right, or one side. Clicking a pill picks that
 *                 side. Shift while dragging means all four sides and Alt means the
 *                 opposite side too. The sides that will move light up before you press.
 *   Input         a number with a unit (px % em rem vw vh) and stepper arrows. Typing
 *                 accepts units, auto and calc() / var() / clamp(). Differing sides read
 *                 "Mixed". The Delete key on a pill, or Alt+click, clears that side.
 *   Reading       values are read the way the browser does: own longhand, then a
 *                 shorthand (margin, margin-inline, padding-block ...), then the computed
 *                 style. Filled pills are set on this rule, plain ones come from another
 *                 rule or the default, and values the pills cannot show (calc(), var())
 *                 stay as they are until you change them.
 *   Writing       longhands while you work. When all four sides of a ring are set they
 *                 fold into the shorthand (`margin: 0 auto`), and editing one side later
 *                 splits it again, so the CSS stays short without any effort.
 *
 * Loaded by installRightPaneFeatures(). api.ts asks for the widget through
 * replaceWidget('spacing', ...). See features/api.ts.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !api.replaceWidget || !shared) return;

  const { esc, round, clamp, splitTokens, createStyleReader, trackDrag } = shared;

  const panel = document.querySelector('.design-panel');

  /* ------------------------------------------------------------------ *
   * Names and small facts
   * ------------------------------------------------------------------ */

  const TYPES = ['margin', 'padding'];
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  const OUTWARD = { top: -1, bottom: 1, left: -1, right: 1 }; // which way of dragging grows a side

  const propOf = (type, side) => `${type}-${side}`;
  const isVertical = (side) => side === 'top' || side === 'bottom';
  const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  const unique = (list) => [...new Set(list)];

  // How each unit behaves: the step for arrow keys and how many pixels of dragging make one step.
  const UNITS = ['px', '%', 'em', 'rem', 'vw', 'vh'];
  const UNIT_CONFIG = {
    px: { step: 1, per: 1 },
    '%': { step: 1, per: 2 },
    em: { step: 0.1, per: 4 },
    rem: { step: 0.1, per: 4 },
    vw: { step: 0.5, per: 3 },
    vh: { step: 0.5, per: 3 },
  };

  // Padding cannot be negative; margins can.
  const clampValue = (type, number) => clamp(number, type === 'padding' ? 0 : -9999, 99999);

  /* ------------------------------------------------------------------ *
   * Shorthands: margin, margin-block, margin-inline (and the same for padding)
   * ------------------------------------------------------------------ */

  const SHORTHANDS = {};
  const DEFAULTS = {};
  TYPES.forEach((type) => {
    SHORTHANDS[type] = SIDES.map((side) => propOf(type, side));
    SHORTHANDS[`${type}-block`] = [propOf(type, 'top'), propOf(type, 'bottom')];
    SHORTHANDS[`${type}-inline`] = [propOf(type, 'left'), propOf(type, 'right')];
    SIDES.forEach((side) => {
      DEFAULTS[propOf(type, side)] = '0px';
    });
  });

  // "1px 2px" -> { margin-top: 1px, ... }. Returns null for anything it cannot split.
  const expand = (name, value) => {
    const tokens = splitTokens(value);
    if (!tokens.length || tokens.length > 4) return null;
    const [type, part] = name.split('-');

    if (!part) {
      const [top, right = top, bottom = top, left = right] = tokens;
      return { [`${type}-top`]: top, [`${type}-right`]: right, [`${type}-bottom`]: bottom, [`${type}-left`]: left };
    }

    if (tokens.length > 2) return null;
    const [first, second = first] = tokens;
    return part === 'block'
      ? { [`${type}-top`]: first, [`${type}-bottom`]: second }
      : { [`${type}-left`]: first, [`${type}-right`]: second };
  };

  const { read } = createStyleReader({ shorthands: SHORTHANDS, expand, defaults: DEFAULTS });

  /* ------------------------------------------------------------------ *
   * Values: "24px", "auto", "calc(1rem + 2px)"
   * ------------------------------------------------------------------ */

  const LENGTH = /^(-?(?:\d+\.?\d*|\.\d+))\s*(px|%|em|rem|vw|vh)?$/i;
  const CSS_FUNCTION = /^(calc|var|clamp|min|max|env)\(.*\)$/i;

  const parse = (raw) => {
    const text = String(raw ?? '').trim();
    if (/^auto$/i.test(text)) return { kind: 'auto', text: 'auto' };
    const match = text.match(LENGTH);
    // A bare number is only a length when it is 0.
    if (match && (match[2] || Number(match[1]) === 0)) {
      return { kind: 'length', number: Number(match[1]), unit: (match[2] || 'px').toLowerCase(), text };
    }
    return { kind: 'custom', text };
  };

  const formatLength = (number, unit) => `${round(number, 2)}${unit}`;

  // The short text drawn on a pill.
  const labelOf = (info) => {
    if (info.kind === 'auto') return 'auto';
    if (info.kind === 'length') {
      const number = String(round(info.number, 2));
      return info.unit === 'px' ? number : `${number}${info.unit}`;
    }
    if (!info.text) return '0';
    // calc(...) and var(...) show as their function name; the full value is in the tooltip.
    const fn = info.text.match(/^([a-z]+)\(/i);
    if (fn) return fn[1].toLowerCase();
    return info.text.length > 6 ? `${info.text.slice(0, 5)}…` : info.text;
  };

  // Changing unit between px, rem and em keeps the size (38px becomes 2.38rem); other units keep the number.
  const SIZE_UNITS = ['px', 'rem', 'em'];
  const convert = (number, from, to) => {
    if (from === to || !SIZE_UNITS.includes(from) || !SIZE_UNITS.includes(to)) return number;
    const pixels = from === 'px' ? number : number * shared.REM;
    return to === 'px' ? round(pixels, 2) : round(pixels / shared.REM, 2);
  };

  // What a side starts from when stepping or scrubbing: its number and unit, or 0px for auto and custom values.
  const baseOf = (type, side) => {
    const info = parse(read(propOf(type, side)).value);
    return info.kind === 'length' ? { number: info.number, unit: info.unit } : { number: 0, unit: 'px' };
  };

  // Text typed in the field to a CSS value, or null when it is not one.
  const fromInput = (type, raw, fallbackUnit) => {
    const text = raw.trim();
    if (!text) return null;
    if (/^auto$/i.test(text)) return type === 'margin' ? 'auto' : null;
    const match = text.match(LENGTH);
    if (match) return formatLength(clampValue(type, Number(match[1])), (match[2] || fallbackUnit).toLowerCase());
    return CSS_FUNCTION.test(text) ? text : null;
  };

  /* ------------------------------------------------------------------ *
   * Scope: which sides the inputs edit (like the Border widget's side buttons)
   * ------------------------------------------------------------------ */

  const iconEdges = {
    top: 'M3 2.5h6',
    bottom: 'M3 9.5h6',
    left: 'M2.5 3v6',
    right: 'M9.5 3v6',
  };

  const SCOPES = [
    { id: 'all', label: 'All sides', sides: SIDES },
    { id: 'vertical', label: 'Top and bottom', sides: ['top', 'bottom'] },
    { id: 'horizontal', label: 'Left and right', sides: ['left', 'right'] },
    { id: 'top', label: 'Top', sides: ['top'] },
    { id: 'right', label: 'Right', sides: ['right'] },
    { id: 'bottom', label: 'Bottom', sides: ['bottom'] },
    { id: 'left', label: 'Left', sides: ['left'] },
  ];

  const scopeSides = (scope) => SCOPES.find((item) => item.id === scope).sides;

  // A ring starts out linked when its four sides are equal, and on its own when they differ,
  // so the first drag never flattens values that were set apart on purpose.
  const inferScope = (type) => {
    const texts = SIDES.map((side) => read(propOf(type, side)).value.trim().toLowerCase());
    return texts.every((text) => text === texts[0]) ? 'all' : 'top';
  };

  // Pressing a side keeps the scope if it already covers that side, otherwise picks that side.
  const scopeAfterPress = (scope, side) => (scope === 'all' || scopeSides(scope).includes(side) ? scope : side);

  // Shift for one gesture means all four sides, Alt means the opposite side too.
  const sidesFor = (scope, side, keys) => {
    if (keys.shiftKey) return SIDES;
    const sides = scopeSides(scopeAfterPress(scope, side));
    return keys.altKey ? unique([...sides, side, OPPOSITE[side]]) : sides;
  };

  const scopeIcon = (sides) =>
    `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true">
      <rect x="2.5" y="2.5" width="7" height="7" rx="1.2" stroke-width="1" opacity="0.4"/>
      ${sides.map((side) => `<path d="${iconEdges[side]}" stroke-width="2"/>`).join('')}
    </svg>`;

  /* ------------------------------------------------------------------ *
   * View state (survives re-renders)
   * ------------------------------------------------------------------ */

  const view = {
    ring: 'padding', // the ring the inputs belong to
    scope: { margin: 'all', padding: 'all' },
    selector: null, // the rule the scopes were chosen for
  };

  let hovered = null; // the pill under the pointer, for the "these will move together" preview
  let dragging = null; // { type, sides } while scrubbing
  const keys = { shiftKey: false, altKey: false };

  /* ------------------------------------------------------------------ *
   * Writing
   * ------------------------------------------------------------------ */

  const write = (type, sides, text) => sides.forEach((side) => api.setStyle(propOf(type, side), text));

  const shorthandText = ([top, right, bottom, left]) => {
    if (top === right && right === bottom && bottom === left) return top;
    if (top === bottom && right === left) return `${top} ${right}`;
    if (right === left) return `${top} ${right} ${bottom}`;
    return `${top} ${right} ${bottom} ${left}`;
  };

  // When all four sides are set, fold them into the shorthand. Writing the shorthand
  // drops the longhands, and editing a longhand later splits it again.
  const collapse = (type) => {
    const props = SIDES.map((side) => propOf(type, side));
    if (!props.every((name) => api.hasValue(name))) return;
    api.setStyle(type, shorthandText(props.map((name) => api.getValue(name, ''))));
  };

  const commit = (type, sides, text) => {
    write(type, sides, text);
    collapse(type);
    paint({ forceInput: true });
  };

  /* ------------------------------------------------------------------ *
   * What each pill and the inputs show
   * ------------------------------------------------------------------ */

  const sideView = (type, side) => {
    const name = propOf(type, side);
    const { value, source } = read(name);
    const info = parse(value);
    const set = source !== 'computed';
    const label = labelOf(info);
    return {
      name,
      label,
      set,
      inherited: !set && !(info.kind === 'length' && info.number === 0),
      selected: view.ring === type && scopeSides(view.scope[type]).includes(side),
      title: `${capitalize(type)} ${side}: ${info.text || '0'}${set ? '' : ' (not set on this rule)'}`,
    };
  };

  // The value the inputs show for a group of sides, or "mixed" when they differ.
  const groupValue = (type, sides) => {
    const reads = sides.map((side) => read(propOf(type, side)));
    const texts = reads.map((item) => item.value.trim().toLowerCase());
    return {
      mixed: texts.some((text) => text !== texts[0]),
      info: parse(reads[0].value),
      set: reads.some((item) => item.source !== 'computed'),
    };
  };

  /* ------------------------------------------------------------------ *
   * Markup
   * ------------------------------------------------------------------ */

  const pillMarkup = (type, side) =>
    `<button type="button" class="sp-pill" data-sp-pill data-type="${type}" data-side="${side}" aria-label="${capitalize(type)} ${side}"></button>`;

  const ringButtons = TYPES.map(
    (type) => `<button type="button" class="cb-seg__btn" data-sp-ring="${type}">${capitalize(type)}</button>`,
  ).join('');

  const scopeButtons = SCOPES.map(
    (scope) =>
      `<button type="button" class="cb-seg__btn" data-sp-scope="${scope.id}" title="${scope.label}" aria-label="${scope.label}">${scopeIcon(
        scope.sides,
      )}</button>`,
  ).join('');

  const SPIN_UP = '<svg viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M1.4 5.2 4 2.6l2.6 2.6"/></svg>';
  const SPIN_DOWN = '<svg viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M1.4 2.8 4 5.4l2.6-2.6"/></svg>';

  const renderWidget = () => {
    // A different rule has different values, so choose the scopes again.
    const selector = api.currentSelector();
    if (selector !== view.selector) {
      view.selector = selector;
      TYPES.forEach((type) => {
        view.scope[type] = inferScope(type);
      });
    }
    return widgetMarkup();
  };

  const widgetMarkup = () => `<div class="sp" data-sp>
      <div class="sp-stage" data-sp-stage>
        <div class="sp-ring sp-ring--margin" data-sp-ring-box="margin"></div>
        <div class="sp-ring sp-ring--padding" data-sp-ring-box="padding"></div>
        <button type="button" class="sp-core" data-sp-center title="Center horizontally: left and right margin auto" aria-label="Center horizontally"><svg viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 1.5v11M22 1.5v11"/><rect x="8" y="3.5" width="8" height="7" rx="1.5"/></svg></button>
        ${SIDES.map((side) => pillMarkup('margin', side)).join('')}
        ${SIDES.map((side) => pillMarkup('padding', side)).join('')}
      </div>
      <div class="cb-hint" data-sp-caption></div>
      <div class="cb-rows">
        <div class="cb-row">
          <span class="cb-row__label">Edit</span>
          <div class="cb-seg cb-seg--2" role="group" aria-label="Margin or padding">${ringButtons}</div>
        </div>
        <div class="cb-row">
          <span class="cb-row__label">Sides</span>
          <div class="cb-seg cb-seg--7" role="group" aria-label="Which sides to edit">${scopeButtons}</div>
        </div>
        <div class="cb-row">
          <span class="cb-row__label">Value</span>
          <div class="cb-row__field">
            <div class="gjs-field cubolt-field">
              <input data-sp-input inputmode="decimal" spellcheck="false" autocomplete="off" aria-label="Spacing value" />
              <select class="cubolt-field__unit" data-sp-unit aria-label="Unit">${UNITS.map(
                (unit) => `<option value="${unit}">${unit}</option>`,
              ).join('')}</select>
              <span class="cubolt-field__spin" aria-hidden="true">
                <button type="button" tabindex="-1" data-sp-step="1" title="Increase">${SPIN_UP}</button>
                <button type="button" tabindex="-1" data-sp-step="-1" title="Decrease">${SPIN_DOWN}</button>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>`;

  /* ------------------------------------------------------------------ *
   * Painting: update what is drawn in place (no re-render, so a drag stays smooth)
   * ------------------------------------------------------------------ */

  const root = () => panel.querySelector('[data-sp]');

  const paintPills = (box) => {
    TYPES.forEach((type) => {
      SIDES.forEach((side) => {
        const state = sideView(type, side);
        const pill = box.querySelector(`[data-sp-pill][data-type="${type}"][data-side="${side}"]`);
        if (!pill) return;
        pill.textContent = state.label;
        pill.title = `${state.title}. Drag to change, Shift for all sides, Alt for the opposite side.`;
        pill.classList.toggle('is-set', state.set);
        pill.classList.toggle('is-inherited', state.inherited);
        pill.classList.toggle('is-selected', state.selected);
      });
      const ring = box.querySelector(`[data-sp-ring-box="${type}"]`);
      ring.dataset.scope = view.scope[type];
      ring.classList.toggle('is-current', view.ring === type);
    });
  };

  const unitOf = (info) => (info.kind === 'length' ? info.unit : 'px');

  const paintControls = (box, { forceInput }) => {
    const type = view.ring;
    const scope = view.scope[type];
    const sides = scopeSides(scope);
    const group = groupValue(type, sides);
    const unit = unitOf(group.info);
    const number = group.info.kind === 'length' ? group.info.number : 0;

    box.querySelectorAll('[data-sp-ring]').forEach((button) => button.classList.toggle('is-active', button.dataset.spRing === type));
    box.querySelectorAll('[data-sp-scope]').forEach((button) => {
      const active = button.dataset.spScope === scope;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    const input = box.querySelector('[data-sp-input]');
    const select = box.querySelector('[data-sp-unit]');
    if (forceInput || document.activeElement !== input) {
      input.value = group.mixed ? '' : group.info.kind === 'length' ? String(round(number, 2)) : group.info.text;
    }
    input.placeholder = group.mixed ? 'Mixed' : '0';
    select.value = unit;

    // The middle box is lit while both side margins are auto.
    const centered = ['left', 'right'].every((side) => parse(read(propOf('margin', side)).value).kind === 'auto');
    box.querySelector('[data-sp-center]').classList.toggle('is-active', centered);

    const scopeLabel = (name) => SCOPES.find((item) => item.id === view.scope[name]).label;
    box.querySelector('[data-sp-caption]').textContent = `Margin: ${scopeLabel('margin')} · Padding: ${scopeLabel('padding')}`;
  };

  function paint({ forceInput = false } = {}) {
    const box = root();
    if (!box) return;
    paintPills(box);
    paintControls(box, { forceInput });
    paintLinks();
    api.syncRows?.();
  }

  // Lights up the sides that move together: the ones being dragged, or the ones that
  // would move if the pill under the pointer were pressed.
  function paintLinks() {
    const box = root();
    if (!box) return;

    let type = null;
    let active = [];
    let preview = [];

    if (dragging) {
      ({ type } = dragging);
      active = dragging.sides;
    } else if (hovered) {
      type = hovered.type;
      preview = sidesFor(view.scope[type], hovered.side, keys);
    }

    box.querySelectorAll('[data-sp-pill]').forEach((pill) => {
      const same = pill.dataset.type === type;
      pill.classList.toggle('is-active', same && active.includes(pill.dataset.side));
      pill.classList.toggle('is-linked', same && preview.includes(pill.dataset.side));
    });
  }

  /* ------------------------------------------------------------------ *
   * Scrubbing a pill
   * ------------------------------------------------------------------ */

  const pressPill = (type, side) => {
    view.ring = type;
    view.scope[type] = scopeAfterPress(view.scope[type], side);
  };

  const focusInput = () => {
    const input = root()?.querySelector('[data-sp-input]');
    input?.focus();
    input?.select();
  };

  // Drag a pill to change its sides. A press that never moves is a click: it selects the
  // side and puts the cursor in the value field, or with Alt it resets just that side.
  const startScrub = (event, type, side) => {
    pressPill(type, side);
    paint();

    const base = baseOf(type, side);
    const config = UNIT_CONFIG[base.unit];
    const pressKeys = { shiftKey: event.shiftKey, altKey: event.altKey };
    let moved = false;

    trackDrag(event, {
      cursor: isVertical(side) ? 'ns-resize' : 'ew-resize',
      onMove: ({ dx, dy, event: moveEvent }) => {
        const distance = (isVertical(side) ? dy : dx) * OUTWARD[side];
        if (!moved && Math.abs(distance) < 3) return;
        moved = true;

        const sides = sidesFor(view.scope[type], side, moveEvent);
        const number = clampValue(type, round(base.number + Math.round(distance / config.per) * config.step, 2));

        write(type, sides, formatLength(number, base.unit));
        dragging = { type, sides };
        paint({ forceInput: true });
      },
      onEnd: () => {
        dragging = null;

        if (moved) {
          collapse(type);
          paint({ forceInput: true });
        } else if (pressKeys.altKey) {
          write(type, [side], '');
          paint({ forceInput: true });
        } else {
          // A plain click picks this side on its own; drag keeps the scope that was chosen.
          view.scope[type] = side;
          paint({ forceInput: true });
          focusInput();
        }
      },
    });
  };

  /* ------------------------------------------------------------------ *
   * Stepping (arrow keys, the spin buttons)
   * ------------------------------------------------------------------ */

  // Each side moves from its own value, so Mixed sides keep their differences.
  const stepSides = (type, sides, direction, event = {}) => {
    sides.forEach((side) => {
      const base = baseOf(type, side);
      const size = UNIT_CONFIG[base.unit].step * (event.shiftKey ? 10 : event.altKey ? 0.1 : 1);
      const number = clampValue(type, round(base.number + direction * size, 2));
      api.setStyle(propOf(type, side), formatLength(number, base.unit));
    });
    collapse(type);
    paint({ forceInput: true });
  };

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  const selectedSides = () => scopeSides(view.scope[view.ring]);

  const unitForInput = () => unitOf(groupValue(view.ring, selectedSides()).info);

  panel?.addEventListener('pointerdown', (event) => {
    const pill = event.target.closest('[data-sp-pill]');
    if (!pill || event.button !== 0) return;
    event.preventDefault();
    startScrub(event, pill.dataset.type, pill.dataset.side);
  });

  panel?.addEventListener('click', (event) => {
    const target = event.target;

    // A pill activated from the keyboard: the mouse path is handled at the end of the drag.
    const pill = target.closest('[data-sp-pill]');
    if (pill && event.detail === 0) {
      view.ring = pill.dataset.type;
      view.scope[view.ring] = pill.dataset.side;
      paint({ forceInput: true });
      focusInput();
      return;
    }

    const ring = target.closest('[data-sp-ring]');
    if (ring) {
      view.ring = ring.dataset.spRing;
      paint({ forceInput: true });
      return;
    }

    const scope = target.closest('[data-sp-scope]');
    if (scope) {
      view.scope[view.ring] = scope.dataset.spScope;
      paint({ forceInput: true });
      return;
    }

    const step = target.closest('[data-sp-step]');
    if (step) {
      stepSides(view.ring, selectedSides(), Number(step.dataset.spStep), event);
      return;
    }

    if (target.closest('[data-sp-center]')) {
      const both = ['left', 'right'];
      const centered = both.every((side) => parse(read(propOf('margin', side)).value).kind === 'auto');
      view.ring = 'margin';
      view.scope.margin = 'horizontal';
      commit('margin', both, centered ? '' : 'auto');
    }
  });

  panel?.addEventListener('input', (event) => {
    const input = event.target.closest?.('[data-sp-input]');
    if (input) {
      const text = fromInput(view.ring, input.value, unitForInput());
      if (text === null) return;
      write(view.ring, selectedSides(), text);
      collapse(view.ring);
      paint();
    }
  });

  panel?.addEventListener('change', (event) => {
    const select = event.target.closest?.('[data-sp-unit]');
    if (select) {
      // The new unit applies to every selected side, each keeping its own number.
      selectedSides().forEach((side) => {
        const info = parse(read(propOf(view.ring, side)).value);
        const number = info.kind === 'length' ? convert(info.number, info.unit, select.value) : 0;
        api.setStyle(propOf(view.ring, side), formatLength(number, select.value));
      });
      collapse(view.ring);
      paint({ forceInput: true });
    }
  });

  panel?.addEventListener('keydown', (event) => {
    const input = event.target.closest?.('[data-sp-input]');
    if (input && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      stepSides(view.ring, selectedSides(), event.key === 'ArrowUp' ? 1 : -1, event);
      input.select();
      return;
    }
    if (input && event.key === 'Enter') {
      input.blur();
      return;
    }

    const pill = event.target.closest?.('[data-sp-pill]');
    if (!pill) return;
    const { type, side } = pill.dataset;

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      pressPill(type, side);
      stepSides(type, sidesFor(view.scope[type], side, {}), event.key === 'ArrowUp' ? 1 : -1, event);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      pressPill(type, side);
      commit(type, sidesFor(view.scope[type], side, {}), '');
    }
  });

  // The sides that would move with the pill under the pointer light up, and follow Shift and Alt.
  panel?.addEventListener('pointerover', (event) => {
    const pill = event.target.closest?.('[data-sp-pill]');
    hovered = pill ? { type: pill.dataset.type, side: pill.dataset.side } : null;
    paintLinks();
  });

  panel?.addEventListener('pointerout', (event) => {
    if (!event.target.closest?.('[data-sp-pill]')) return;
    hovered = null;
    paintLinks();
  });

  const trackKeys = (event) => {
    if (keys.shiftKey === event.shiftKey && keys.altKey === event.altKey) return;
    keys.shiftKey = event.shiftKey;
    keys.altKey = event.altKey;
    paintLinks();
  };
  window.addEventListener('keydown', trackKeys);
  window.addEventListener('keyup', trackKeys);

  /* ------------------------------------------------------------------ *
   * Go
   * ------------------------------------------------------------------ */

  // The widget is drawn empty and filled in right after it is in the page, before the browser paints.
  api.replaceWidget('spacing', () => {
    queueMicrotask(paint);
    return renderWidget();
  });
})();

export {};
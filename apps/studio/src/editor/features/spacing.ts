// @ts-nocheck
/*
 * Feature: Spacing (margin and padding) inside Size.
 *
 * The alignment box from the monochrome UI kit: a dashed margin ring whose
 * four values sit on the edges, wrapping a solid padding ring with its own
 * values and a centre button that shows the element's width × height (and
 * centres it by setting the horizontal margins to auto).
 *
 *   Box edges      type a length (px % em rem vw vh), auto or calc() / var() /
 *                   clamp(); drag an edge to scrub it; Alt+click clears it;
 *                   ArrowUp/Down steps it.
 *   Link sides     All links the four sides of a ring, V / H links top+bottom
 *                   and left+right, Each edits one side at a time. The tabs
 *                   follow whichever ring (margin or padding) you are editing.
 *   Reading         own longhand, then a shorthand (margin, margin-inline,
 *                   padding-block ...), then the computed style. Filled values
 *                   are set on this rule; muted ones come from elsewhere.
 *   Writing         longhands while you work. When all four sides of a ring are
 *                   set they fold into the shorthand (`margin: 0 auto`), and
 *                   editing one side later splits it again.
 *
 * Exposed as window.CuboltSpacing.renderGroup(). Size renders it as a nested
 * collapsible `.cb-group`, so there is no standalone Spacing sector.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !shared) return;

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

  // How each unit behaves: the step for arrow keys and how many pixels of dragging make one step.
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

  const CHEVRON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4l4 4-4 4"/></svg>';
  const REFRESH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3"/></svg>';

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

  const ALL_SPACING_PROPS = [
    ...SIDES.flatMap((side) => TYPES.map((type) => propOf(type, side))),
    ...Object.keys(SHORTHANDS),
  ];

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

  // The short text drawn in the box.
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
   * Link sides: All / V / H / Each, per ring (margin, padding)
   * ------------------------------------------------------------------ */

  const LINK_MODES = [
    { id: 'all', label: 'All', title: 'All four sides linked' },
    { id: 'vh', label: 'V / H', title: 'Vertical pair and horizontal pair linked' },
    { id: 'each', label: 'Each', title: 'Each side on its own' },
  ];

  const modeSides = (mode, side) => {
    if (mode === 'all') return SIDES;
    if (mode === 'vh') return isVertical(side) ? ['top', 'bottom'] : ['left', 'right'];
    return [side];
  };

  // A ring starts linked when its sides agree, paired when top=bottom and
  // left=right, and individual when they differ.
  const inferMode = (type) => {
    const texts = SIDES.map((side) => read(propOf(type, side)).value.trim().toLowerCase());
    if (texts.every((text) => text === texts[0])) return 'all';
    if (texts[0] === texts[2] && texts[1] === texts[3]) return 'vh';
    return 'each';
  };

  // Shift for one gesture means all four sides, Alt adds the opposite side too.
  const sidesFor = (type, side, keys = {}) => {
    if (keys.shiftKey) return SIDES;
    const sides = modeSides(view.mode[type], side);
    return keys.altKey ? [...new Set([...sides, side, OPPOSITE[side]])] : sides;
  };

  /* ------------------------------------------------------------------ *
   * View state (survives re-renders)
   * ------------------------------------------------------------------ */

  const view = {
    ring: 'margin', // the ring the Link sides tabs belong to
    mode: { margin: 'all', padding: 'all' },
    selector: null, // the rule the link modes were chosen for
    open: true,
  };

  let dragging = null; // { type, sides } while scrubbing

  const syncSelector = () => {
    const selector = api.currentSelector();
    if (selector === view.selector) return;
    view.selector = selector;
    TYPES.forEach((type) => {
      view.mode[type] = inferMode(type);
    });
  };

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

  /* ------------------------------------------------------------------ *
   * Markup
   * ------------------------------------------------------------------ */

  const sideState = (type, side) => {
    const name = propOf(type, side);
    const { value, source } = read(name);
    const info = parse(value);
    const set = source !== 'computed';
    return {
      name,
      label: labelOf(info),
      full: info.text || '0',
      set,
      title: `${capitalize(type)} ${side}: ${info.text || '0'}${set ? '' : ' (not set on this rule)'}`,
    };
  };

  const coreLabel = () => {
    const compact = (prop) => {
      if (!api.hasValue(prop)) return 'auto';
      return labelOf(parse(api.getValue(prop, '')));
    };
    return `${compact('width')} × ${compact('height')}`;
  };

  const sideClass = { top: 't', right: 'r', bottom: 'b', left: 'l' };

  const sideInput = (type, side) => {
    const state = sideState(type, side);
    return `<input class="${sideClass[side]}${state.set ? ' is-set' : ''}" data-sp-side="${esc(
      state.name,
    )}" value="${esc(state.label)}" placeholder="0" inputmode="decimal" spellcheck="false" autocomplete="off" aria-label="${esc(
      capitalize(type),
    )} ${side}" title="${esc(state.title)}" />`;
  };

  const renderGroup = () => {
    syncSelector();
    const mode = view.mode[view.ring];
    const links = LINK_MODES.map(
      (item) =>
        `<button type="button" role="tab" class="cb-tab cb-tab--sm${
          item.id === mode ? ' is-active' : ''
        }" data-sp-link="${item.id}" title="${esc(item.title)}" aria-selected="${item.id === mode}">${esc(
          item.label,
        )}</button>`,
    ).join('');

    return `<section class="cb-group sp-group sp${view.open ? ' is-open' : ''}" data-sp data-sp-group-box>
      <div class="cb-group__head">
        <button type="button" class="cb-group__toggle" data-sp-group aria-expanded="${view.open}">
          ${CHEVRON}Spacing
        </button>
        <div class="cb-group__tools">
          <button type="button" class="cb-iconbtn" data-sp-reset="${esc(
            ALL_SPACING_PROPS.join(','),
          )}" title="Reset Spacing" aria-label="Reset Spacing">${REFRESH}</button>
        </div>
      </div>
      <div class="cb-group__body">
        <div class="cb-box">
          <span class="cb-box__tag">margin</span>
          ${SIDES.map((side) => sideInput('margin', side)).join('')}
          <div class="cb-box cb-box--inner" style="grid-area:c">
            <span class="cb-box__tag">padding</span>
            ${SIDES.map((side) => sideInput('padding', side)).join('')}
            <button type="button" class="cb-box__core" data-sp-center title="Center horizontally: left and right margin auto" aria-label="Center horizontally">${esc(
              coreLabel(),
            )}</button>
          </div>
        </div>
        <div class="cb-row cb-row--stack">
          <span class="cb-label">Link sides</span>
          <div class="cb-stack">
            <div class="cb-tabs cb-tabs--fill" role="tablist" aria-label="Link spacing sides">${links}</div>
          </div>
        </div>
      </div>
    </section>`;
  };

  /* ------------------------------------------------------------------ *
   * Painting: update what is drawn in place (no re-render, so a drag stays smooth)
   * ------------------------------------------------------------------ */

  const root = () => panel?.querySelector('[data-sp]');

  function paint({ forceInput = false } = {}) {
    const box = root();
    if (!box) return;
    syncSelector();

    TYPES.forEach((type) => {
      SIDES.forEach((side) => {
        const input = box.querySelector(`[data-sp-side="${type}-${side}"]`);
        if (!input) return;
        const state = sideState(type, side);
        if (forceInput || document.activeElement !== input) input.value = state.label;
        input.classList.toggle('is-set', state.set);
        input.title = state.title;
      });
    });

    const mode = view.mode[view.ring];
    box.querySelectorAll('[data-sp-link]').forEach((button) => {
      const active = button.dataset.spLink === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });

    const core = box.querySelector('[data-sp-center]');
    if (core) {
      core.textContent = coreLabel();
      const centered = ['left', 'right'].every((side) => parse(read(propOf('margin', side)).value).kind === 'auto');
      core.classList.toggle('is-active', centered);
    }

    api.syncRows?.();
  }

  /* ------------------------------------------------------------------ *
   * Scrubbing a side (drag an edge-left value)
   * ------------------------------------------------------------------ */

  const startScrub = (event, type, side) => {
    view.ring = type;
    const base = baseOf(type, side);
    const config = UNIT_CONFIG[base.unit] || UNIT_CONFIG.px;
    let moved = false;

    trackDrag(event, {
      cursor: isVertical(side) ? 'ns-resize' : 'ew-resize',
      onMove: ({ dx, dy, event: moveEvent }) => {
        const distance = (isVertical(side) ? dy : dx) * OUTWARD[side];
        if (!moved && Math.abs(distance) < 3) return;
        if (!moved) {
          moved = true;
          const input = panel?.querySelector(`[data-sp-side="${type}-${side}"]`);
          input?.blur();
          window.getSelection?.()?.removeAllRanges?.();
        }

        const sides = sidesFor(type, side, moveEvent);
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
        }
      },
    });
  };

  const stepSides = (type, sides, direction, event = {}) => {
    sides.forEach((side) => {
      const base = baseOf(type, side);
      const config = UNIT_CONFIG[base.unit] || UNIT_CONFIG.px;
      const size = config.step * (event.shiftKey ? 10 : event.altKey ? 0.1 : 1);
      const number = clampValue(type, round(base.number + direction * size, 2));
      api.setStyle(propOf(type, side), formatLength(number, base.unit));
    });
    collapse(type);
    paint({ forceInput: true });
  };

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  const sideOf = (target) => {
    const input = target?.closest?.('[data-sp-side]');
    if (!input) return null;
    const match = input.dataset.spSide.match(/^(margin|padding)-(top|right|bottom|left)$/);
    return match ? { input, type: match[1], side: match[2] } : null;
  };

  panel?.addEventListener('focusin', (event) => {
    const hit = sideOf(event.target);
    if (!hit) return;
    view.ring = hit.type;
    paint();
  });

  panel?.addEventListener('pointerdown', (event) => {
    const hit = sideOf(event.target);
    if (!hit || event.button !== 0) return;
    view.ring = hit.type;
    startScrub(event, hit.type, hit.side);
  });

  panel?.addEventListener('click', (event) => {
    const target = event.target;

    const group = target.closest?.('[data-sp-group]');
    if (group) {
      view.open = !view.open;
      api.refresh();
      return;
    }

    const reset = target.closest?.('[data-sp-reset]');
    if (reset) {
      (reset.dataset.spReset || '').split(',').filter(Boolean).forEach((prop) => api.setStyle(prop, ''));
      api.refresh();
      return;
    }

    const link = target.closest?.('[data-sp-link]');
    if (link) {
      view.mode[view.ring] = link.dataset.spLink;
      paint({ forceInput: true });
      return;
    }

    const hit = sideOf(target);
    if (hit && event.altKey) {
      event.preventDefault();
      write(hit.type, [hit.side], '');
      paint({ forceInput: true });
      return;
    }

    if (target.closest?.('[data-sp-center]')) {
      const both = ['left', 'right'];
      const centered = both.every((side) => parse(read(propOf('margin', side)).value).kind === 'auto');
      view.ring = 'margin';
      write('margin', both, centered ? '' : 'auto');
      collapse('margin');
      paint({ forceInput: true });
    }
  });

  panel?.addEventListener('input', (event) => {
    if (event.__cuboltScrub) return;
    const hit = sideOf(event.target);
    if (!hit) return;
    const text = fromInput(hit.type, hit.input.value, 'px');
    if (text === null) return;
    view.ring = hit.type;
    const sides = modeSides(view.mode[hit.type], hit.side);
    write(hit.type, sides, text);
    collapse(hit.type);
    paint();
  });

  // Capture phase: property views stop propagation of `change`, so the final
  // side value would otherwise never be committed/normalised.
  panel?.addEventListener(
    'change',
    (event) => {
      if (event.__cuboltScrub) return;
      const hit = sideOf(event.target);
      if (!hit) return;
      const text = fromInput(hit.type, hit.input.value, 'px');
      if (text !== null) {
        write(hit.type, modeSides(view.mode[hit.type], hit.side), text);
        collapse(hit.type);
      }
      paint({ forceInput: document.activeElement !== hit.input });
    },
    true,
  );

  panel?.addEventListener('keydown', (event) => {
    const hit = sideOf(event.target);
    if (!hit) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      stepSides(
        hit.type,
        modeSides(view.mode[hit.type], hit.side),
        event.key === 'ArrowUp' ? 1 : -1,
        event,
      );
      hit.input.select();
      return;
    }
    if (event.key === 'Enter') {
      hit.input.blur();
    }
  });

  /* ------------------------------------------------------------------ *
   * Go
   * ------------------------------------------------------------------ */

  window.CuboltSpacing = { renderGroup };
})();

export {};

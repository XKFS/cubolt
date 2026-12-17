// @ts-nocheck
/*
 * Feature: Webflow-style Layout section.
 *
 * Replaces the General, Flex and Flex item sectors with one "Layout" sector:
 *
 *   Display          icon buttons + "other" select
 *   Flex container   live preview with a clickable 3x3 alignment pad, direction,
 *                    wrap, justify, align, content, gap (linked / split)
 *   Grid container   live preview + pad, columns, rows, gap, align, justify
 *   Flex child       size presets, grow / shrink / basis, align self, order
 *   Position         one box: type in the centre, offsets around it, then z-index
 *   Overflow & flow  overflow, visibility, float, clear, box sizing, vertical align
 *   Advanced         raw inputs for the rarer properties
 *
 * Built for editing existing sites, so every control reads the rule the way the
 * browser would: longhand first, then a shorthand that sets it (`flex-flow`,
 * `place-items`, `gap`, `flex`, `inset`, `overflow`), then the computed style.
 * Editing a longhand splits any shorthand that also sets it, so the two never
 * fight. Values the icons cannot show appear as a "custom" chip you can clear.
 *
 * Loaded by installRightPaneFeatures() after the editor is created. See
 * features/api.ts.
 */
(() => {
  const api = window.CuboltProto;
  if (!api || !api.replaceSectors || !window.CuboltShared) return;

  const panel = document.querySelector('.design-panel');

  /* ------------------------------------------------------------------ *
   * Small helpers (the rest live in shared.js)
   * ------------------------------------------------------------------ */

  const { esc, isNumber, splitTokens, createStyleReader, unitField: sharedUnitField } =
    window.CuboltShared;

  // "safe center" and "first baseline" are one value, not two.
  const alignTokens = (value) => {
    const tokens = splitTokens(value);
    const merged = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (/^(safe|unsafe|first|last)$/.test(tokens[i]) && tokens[i + 1]) {
        merged.push(`${tokens[i]} ${tokens[i + 1]}`);
        i += 1;
      } else {
        merged.push(tokens[i]);
      }
    }
    return merged;
  };

  /* ------------------------------------------------------------------ *
   * Shorthands: split them, read them, and keep them from fighting
   * ------------------------------------------------------------------ */

  const DIRECTION_VALUES = ['row', 'row-reverse', 'column', 'column-reverse'];
  const WRAP_VALUES = ['nowrap', 'wrap', 'wrap-reverse'];

  const SHORTHANDS = {
    'flex-flow': ['flex-direction', 'flex-wrap'],
    'place-items': ['align-items', 'justify-items'],
    'place-content': ['align-content', 'justify-content'],
    'place-self': ['align-self', 'justify-self'],
    gap: ['row-gap', 'column-gap'],
    flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
    inset: ['top', 'right', 'bottom', 'left'],
    overflow: ['overflow-x', 'overflow-y'],
  };

  const parseFlex = (value) => {
    const text = String(value).trim().toLowerCase();
    if (text === 'none') return { grow: '0', shrink: '0', basis: 'auto' };
    if (text === 'auto') return { grow: '1', shrink: '1', basis: 'auto' };
    if (text === 'initial') return { grow: '0', shrink: '1', basis: 'auto' };

    const [a, b, c] = splitTokens(text);
    const count = splitTokens(text).length;
    if (count === 1) {
      if (isNumber(a)) return { grow: a, shrink: '1', basis: '0%' };
      if (/^(inherit|unset|revert|revert-layer)$/.test(a)) return null;
      return { grow: '1', shrink: '1', basis: a };
    }
    if (count === 2 && isNumber(a)) {
      return isNumber(b)
        ? { grow: a, shrink: b, basis: '0%' }
        : { grow: a, shrink: '1', basis: b };
    }
    if (count === 3 && isNumber(a) && isNumber(b)) return { grow: a, shrink: b, basis: c };
    return null;
  };

  // Returns { longhand: value } for a shorthand, or null when it cannot be split.
  const expandShorthand = (name, value) => {
    const tokens = splitTokens(value);
    if (!tokens.length) return null;

    if (name === 'flex-flow') {
      const out = {};
      tokens.forEach((token) => {
        if (DIRECTION_VALUES.includes(token)) out['flex-direction'] = token;
        if (WRAP_VALUES.includes(token)) out['flex-wrap'] = token;
      });
      return Object.keys(out).length ? out : null;
    }

    if (name.startsWith('place-')) {
      const [first, second = first] = alignTokens(value);
      const [alignProp, justifyProp] = SHORTHANDS[name];
      return { [alignProp]: first, [justifyProp]: second };
    }

    if (name === 'gap') return { 'row-gap': tokens[0], 'column-gap': tokens[1] ?? tokens[0] };

    if (name === 'flex') {
      const flex = parseFlex(value);
      return flex && { 'flex-grow': flex.grow, 'flex-shrink': flex.shrink, 'flex-basis': flex.basis };
    }

    if (name === 'inset') {
      return {
        top: tokens[0],
        right: tokens[1] ?? tokens[0],
        bottom: tokens[2] ?? tokens[0],
        left: tokens[3] ?? tokens[1] ?? tokens[0],
      };
    }

    if (name === 'overflow') return { 'overflow-x': tokens[0], 'overflow-y': tokens[1] ?? tokens[0] };

    return null;
  };

  /* ------------------------------------------------------------------ *
   * Reading values: set -> shorthand -> computed
   * ------------------------------------------------------------------ */

  // Used when the browser gives no computed value (or in a test environment).
  const DEFAULTS = {
    display: 'block',
    position: 'static',
    float: 'none',
    clear: 'none',
    overflow: 'visible',
    'overflow-x': 'visible',
    'overflow-y': 'visible',
    visibility: 'visible',
    'box-sizing': 'content-box',
    'vertical-align': 'baseline',
    'flex-direction': 'row',
    'flex-wrap': 'nowrap',
    'justify-content': 'normal',
    'align-items': 'normal',
    'align-content': 'normal',
    'justify-items': 'normal',
    'align-self': 'auto',
    order: '0',
    'flex-grow': '0',
    'flex-shrink': '1',
    'flex-basis': 'auto',
  };

  // Own declaration -> shorthand -> computed style; see shared.js.
  const { read, fieldValue, fromShorthand, withShorthands } = createStyleReader({
    shorthands: SHORTHANDS,
    expand: expandShorthand,
    defaults: DEFAULTS,
  });

  // Overflow is shown as one control, so x and y are read together.
  const readOverflow = () => {
    const x = read('overflow-x');
    const y = read('overflow-y');
    const source = x.source !== 'computed' || y.source !== 'computed' ? 'set' : 'computed';
    return x.value === y.value
      ? { value: x.value, source }
      : { value: '', source, custom: `${x.value} / ${y.value}` };
  };

  const readEffective = (prop) => (prop === 'overflow' ? readOverflow() : read(prop));

  const ALIGN_PROPS = ['justify-content', 'align-items', 'align-content', 'justify-items', 'align-self'];

  // Two spellings of the same value compare equal: start == flex-start, etc.
  const canon = (prop, raw) => {
    let value = String(raw ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s+/g, ' ');
    if (!ALIGN_PROPS.includes(prop)) return value;
    if (value === 'start') value = 'flex-start';
    if (value === 'end') value = 'flex-end';
    if (value === 'first baseline') value = 'baseline';
    if (value === 'normal') {
      if (prop === 'align-self') return 'auto';
      return prop === 'justify-content' ? 'flex-start' : 'stretch';
    }
    return value;
  };

  /* ------------------------------------------------------------------ *
   * Icons
   * ------------------------------------------------------------------ */

  const svg = (body) =>
    `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const FRAME = '<rect x="1.5" y="1.5" width="17" height="17" rx="2" opacity="0.3"/>';
  const bar = (x, y, w, h) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.7" fill="currentColor" stroke="none"/>`;
  const tile = (x, y) =>
    `<rect x="${x}" y="${y}" width="4.2" height="4.2" rx="0.8" opacity="0.75"/>`;
  const tiles = (xs, y) => xs.map((x) => tile(x, y)).join('');

  const ICON = {
    block: svg(FRAME + bar(3.5, 4.5, 13, 3.5) + bar(3.5, 10.5, 13, 3.5)),
    flex: svg(FRAME + bar(4.5, 5, 3, 10) + bar(8.5, 5, 3, 10) + bar(12.5, 5, 3, 10)),
    grid: svg(
      FRAME +
        [4.5, 10.5].map((x) => [4.5, 10.5].map((y) => bar(x, y, 5, 5)).join('')).join(''),
    ),
    inlineBlock: svg(
      FRAME + bar(3, 9, 3, 2) + '<rect x="7.5" y="6" width="5" height="8" rx="1"/>' + bar(14, 9, 3, 2),
    ),
    inline: svg(FRAME + bar(3, 9, 4, 2) + bar(8, 9, 4, 2) + bar(13, 9, 4, 2)),
    none: svg('<circle cx="10" cy="10" r="6.5"/><path d="M5.4 14.6l9.2-9.2"/>'),
    link: svg(
      '<path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.8.8"/><path d="M11.5 8.5a3 3 0 0 0-4.2 0L5 10.8a3 3 0 0 0 4.2 4.2l.8-.8"/>',
    ),
  };

  const justifyIcon = (xs) => svg(FRAME + xs.map((x) => bar(x, 5.5, 2.6, 9)).join(''));

  // Three bars of different heights, placed the way align-items would place them.
  const alignIcon = (kind) => {
    const heights = [9, 5, 7];
    const xs = [4.5, 9, 13.5];
    const bars = heights.map((height, index) => {
      if (kind === 'stretch') return bar(xs[index], 3.5, 3, 13);
      if (kind === 'flex-start') return bar(xs[index], 3.5, 3, height);
      if (kind === 'flex-end') return bar(xs[index], 16.5 - height, 3, height);
      if (kind === 'baseline') return bar(xs[index], 12.5 - height * 0.8, 3, height * 0.8 + 3);
      return bar(xs[index], (20 - height) / 2, 3, height);
    });
    const baseline = kind === 'baseline' ? '<path d="M3.5 12.5h13" opacity="0.35"/>' : '';
    return svg(FRAME + baseline + bars.join(''));
  };

  const contentIcon = (ys) => svg(FRAME + ys.map((y) => bar(4, y, 12, 2.2)).join(''));

  const floatIcon = (side) => {
    const x = side === 'right' ? 11.5 : 3.5;
    const textX = side === 'right' ? 3.5 : 10;
    const lines =
      side === 'none'
        ? bar(3.5, 5, 13, 1.8) + bar(3.5, 9, 13, 1.8) + bar(3.5, 13, 13, 1.8)
        : bar(textX, 5, 6.5, 1.8) + bar(textX, 8.8, 6.5, 1.8) + bar(3.5, 13, 13, 1.8);
    return svg(FRAME + (side === 'none' ? '' : `<rect x="${x}" y="4.5" width="5" height="5.5" rx="0.8"/>`) + lines);
  };

  const DIRECTION_ITEMS = [
    { value: 'row', label: 'Row', icon: svg('<path d="M3 10h13"/><path d="M12 6l4 4-4 4"/>') },
    { value: 'column', label: 'Column', icon: svg('<path d="M10 3v13"/><path d="M6 12l4 4 4-4"/>') },
    { value: 'row-reverse', label: 'Row reverse', icon: svg('<path d="M17 10H4"/><path d="M8 6l-4 4 4 4"/>') },
    { value: 'column-reverse', label: 'Column reverse', icon: svg('<path d="M10 17V4"/><path d="M6 8l4-4 4 4"/>') },
  ];

  const WRAP_ITEMS = [
    { value: 'nowrap', label: 'No wrap', icon: svg(tiles([2.5, 8.2, 13.9], 8.2)) },
    { value: 'wrap', label: 'Wrap', icon: svg(tiles([2.5, 8.2, 13.9], 4.6) + tiles([2.5, 8.2], 11)) },
    { value: 'wrap-reverse', label: 'Wrap reverse', icon: svg(tiles([2.5, 8.2], 4.6) + tiles([2.5, 8.2, 13.9], 11)) },
  ];

  const JUSTIFY_ITEMS = [
    { value: 'flex-start', label: 'Start', icon: justifyIcon([2.4, 5.8, 9.2]) },
    { value: 'center', label: 'Center', icon: justifyIcon([5.4, 8.7, 12]) },
    { value: 'flex-end', label: 'End', icon: justifyIcon([8.2, 11.6, 15]) },
    { value: 'space-between', label: 'Space between', icon: justifyIcon([2.2, 8.7, 15.2]) },
    { value: 'space-around', label: 'Space around', icon: justifyIcon([3.4, 8.7, 14]) },
    { value: 'space-evenly', label: 'Space evenly', icon: justifyIcon([2.6, 8.7, 14.8]) },
  ];

  const ALIGN_ITEMS = [
    { value: 'flex-start', label: 'Start', icon: alignIcon('flex-start') },
    { value: 'center', label: 'Center', icon: alignIcon('center') },
    { value: 'flex-end', label: 'End', icon: alignIcon('flex-end') },
    { value: 'stretch', label: 'Stretch', icon: alignIcon('stretch') },
    { value: 'baseline', label: 'Baseline', icon: alignIcon('baseline') },
  ];

  const CONTENT_ITEMS = [
    { value: 'flex-start', label: 'Start', icon: contentIcon([4, 7.3, 10.6]) },
    { value: 'center', label: 'Center', icon: contentIcon([6, 9.3, 12.6]) },
    { value: 'flex-end', label: 'End', icon: contentIcon([7.4, 10.7, 14]) },
    { value: 'stretch', label: 'Stretch', icon: contentIcon([3.5, 8.4, 13.3]) },
    { value: 'space-between', label: 'Space between', icon: contentIcon([3.8, 8.9, 14]) },
    { value: 'space-around', label: 'Space around', icon: contentIcon([4.6, 8.9, 13.2]) },
  ];

  // Grid alignment writes the plain keywords (`start`, `end`), not the flex ones.
  const GRID_ALIGN_ITEMS = [
    { value: 'flex-start', write: 'start', label: 'Start', icon: alignIcon('flex-start') },
    { value: 'center', label: 'Center', icon: alignIcon('center') },
    { value: 'flex-end', write: 'end', label: 'End', icon: alignIcon('flex-end') },
    { value: 'stretch', label: 'Stretch', icon: alignIcon('stretch') },
  ];

  const SELF_ITEMS = [{ value: 'auto', label: 'Auto', text: 'Auto' }, ...ALIGN_ITEMS];

  const FLOAT_ITEMS = [
    { value: 'none', label: 'None', icon: floatIcon('none') },
    { value: 'left', label: 'Float left', icon: floatIcon('left') },
    { value: 'right', label: 'Float right', icon: floatIcon('right') },
  ];

  const CLEAR_ITEMS = ['none', 'left', 'right', 'both'].map((value) => ({
    value,
    label: `Clear ${value}`,
    text: value[0].toUpperCase() + value.slice(1),
  }));

  const OVERFLOW_ITEMS = ['visible', 'hidden', 'scroll', 'auto', 'clip'].map((value) => ({
    value,
    label: `Overflow ${value}`,
    text: value[0].toUpperCase() + value.slice(1),
  }));

  const VISIBILITY_ITEMS = ['visible', 'hidden', 'collapse'].map((value) => ({
    value,
    label: `Visibility ${value}`,
    text: value[0].toUpperCase() + value.slice(1),
  }));

  const BOX_SIZING_ITEMS = [
    { value: 'content-box', label: 'content-box', text: 'Content' },
    { value: 'border-box', label: 'border-box', text: 'Border' },
  ];

  const DISPLAY_ITEMS = [
    { value: 'block', label: 'Block', icon: ICON.block },
    { value: 'flex', label: 'Flex', icon: ICON.flex },
    { value: 'grid', label: 'Grid', icon: ICON.grid },
    { value: 'inline-block', label: 'Inline block', icon: ICON.inlineBlock },
    { value: 'inline', label: 'Inline', icon: ICON.inline },
    { value: 'none', label: 'None', icon: ICON.none },
  ];

  const OTHER_DISPLAY = [
    'contents',
    'flow-root',
    'inline-flex',
    'inline-grid',
    'table',
    'inline-table',
    'table-row',
    'table-cell',
    'table-row-group',
    'table-header-group',
    'table-footer-group',
    'table-column',
    'table-column-group',
    'table-caption',
    'list-item',
  ];

  const POSITION_VALUES = ['static', 'relative', 'absolute', 'fixed', 'sticky'];
  const VERTICAL_ALIGN_VALUES = ['baseline', 'top', 'middle', 'bottom', 'text-top', 'text-bottom', 'sub', 'super'];
  const COLUMN_PRESETS = [
    { value: '1fr', label: '1' },
    { value: 'repeat(2, 1fr)', label: '2' },
    { value: 'repeat(3, 1fr)', label: '3' },
    { value: 'repeat(4, 1fr)', label: '4' },
    { value: 'repeat(auto-fit, minmax(240px, 1fr))', label: 'Auto' },
  ];

  // Rarer properties: a raw input each, covering everything the controls skip.
  const ADVANCED_PROPS = [
    ['flex-flow', 'row wrap'],
    ['flex', '1 1 0%'],
    ['gap', '10px 20px'],
    ['inset', '0 auto'],
    ['inset-block', '1rem auto'],
    ['inset-inline', 'auto 2rem'],
    ['place-items', 'center stretch'],
    ['place-content', 'center space-between'],
    ['place-self', 'center end'],
    ['justify-items', 'center'],
    ['justify-self', 'center'],
    ['grid-auto-flow', 'row dense'],
    ['grid-auto-rows', 'minmax(100px, auto)'],
    ['grid-auto-columns', '1fr'],
    ['grid-template-areas', '"a b" "c d"'],
    ['isolation', 'isolate'],
    ['contain', 'layout paint'],
    ['content-visibility', 'auto'],
    ['will-change', 'transform'],
    ['writing-mode', 'vertical-rl'],
    ['direction', 'rtl'],
  ];

  /* ------------------------------------------------------------------ *
   * View state (survives re-renders)
   * ------------------------------------------------------------------ */

  const openGroups = new Set(['child', 'position']);
  let gapSplit = false;

  /* ------------------------------------------------------------------ *
   * Controls
   * ------------------------------------------------------------------ */

  const customChip = (clearProps, text) =>
    `<button type="button" class="cubolt-lay-custom" data-lay-clear="${esc(
      clearProps.join(','),
    )}" title="Custom value. Click to clear." aria-label="Clear custom value ${esc(text)}"><span>${esc(
      text,
    )}</span><span aria-hidden="true">&times;</span></button>`;

  // Same markup as the core numeric field, so core handles typing, units and steppers.
  const unitField = (prop, units, placeholder = '0', shown = fieldValue(prop)) =>
    sharedUnitField(prop, units, { placeholder, shown });

  const textField = (prop, placeholder = '', value = fieldValue(prop), attrs = '') =>
    `<div class="gjs-field"><input data-style-input="${esc(prop)}" value="${esc(
      value,
    )}" placeholder="${esc(placeholder)}" spellcheck="false" aria-label="${esc(prop)}" ${attrs} /></div>`;

  const selectField = (prop, values, state) => {
    const items = values.includes(state.value) ? values : [state.value, ...values].filter(Boolean);
    const options = items
      .map((item) => `<option value="${esc(item)}"${item === state.value ? ' selected' : ''}>${esc(item)}</option>`)
      .join('');
    return `<div class="gjs-field gjs-field--select"><select data-style-input="${esc(
      prop,
    )}" aria-label="${esc(prop)}">${options}</select></div>`;
  };

  // A row of icon (or text) buttons for one property.
  //   rotate: 'cw' | 'ccw' turns the icons for column layouts
  //   clear:  properties the custom chip clears (defaults to [prop])
  //   chip:   false hides the custom chip (used where a text field sits beside the buttons)
  const buttonGroup = (prop, items, { rotate = '', clear = [prop], chip = true } = {}) => {
    const { value, source, custom } = readEffective(prop);
    const current = canon(prop, value);
    const matched = items.some((item) => item.value === current);

    const buttons = items
      .map((item) => {
        const active = item.value === current;
        const classes = [
          'cubolt-lay-btn',
          item.text ? 'cubolt-lay-btn--text' : '',
          active ? 'is-active' : '',
          active && source === 'computed' ? 'is-inferred' : '',
        ];
        return `<button type="button" class="${classes.filter(Boolean).join(' ')}" data-lay-set="${esc(
          prop,
        )}" data-value="${esc(item.value)}" data-write="${esc(item.write || item.value)}" title="${esc(
          item.label,
        )}" aria-label="${esc(item.label)}" aria-pressed="${active}">${item.icon || esc(item.text)}</button>`;
      })
      .join('');

    const chipText = custom || (source !== 'computed' && value && !matched ? value : '');
    const fill = items.every((item) => item.text) ? ' cubolt-lay-btns--fill' : '';
    return `<div class="cubolt-lay-control">
      <div class="cubolt-lay-btns${fill}${rotate ? ` is-rot-${rotate}` : ''}" role="group" aria-label="${esc(
        prop,
      )}">${buttons}</div>
      ${chip && chipText ? customChip(clear, chipText) : ''}
    </div>`;
  };

  // stack: label above the control, for wide controls that need the full width.
  const row = (label, props, control, { stack = false } = {}) => {
    const hasValue = withShorthands(props).some((prop) => api.hasValue(prop));
    return `<div class="cubolt-lay-row${stack ? ' cubolt-lay-row--stack' : ''}${hasValue ? ' has-value' : ''}" data-prop-row="${esc(
      withShorthands(props).join(','),
    )}">
      <div class="cubolt-lay-row__label"><span>${esc(label)}</span><button type="button" class="gjs-sm-clear" data-lay-clear="${esc(
        props.join(','),
      )}" title="Clear ${esc(label)}" aria-label="Clear ${esc(label)}">&times;</button></div>
      <div class="cubolt-lay-row__field">${control}</div>
    </div>`;
  };

  const section = (rows) => `<div class="cubolt-lay-section">${rows.filter(Boolean).join('')}</div>`;

  const group = (id, title, body) => {
    const open = openGroups.has(id);
    return `<div class="cubolt-lay-group${open ? ' is-open' : ''}">
      <button type="button" class="cubolt-lay-group__head" data-lay-group="${id}" aria-expanded="${open}">
        <span class="cubolt-lay-group__caret" aria-hidden="true"></span>${esc(title)}
      </button>
      ${open ? `<div class="cubolt-lay-group__body">${body}</div>` : ''}
    </div>`;
  };

  /* ------------------------------------------------------------------ *
   * Display + mini preview
   * ------------------------------------------------------------------ */

  const displayBlock = () => {
    const { value, source } = read('display');
    const current = canon('display', value);
    const buttons = DISPLAY_ITEMS.map((item) => {
      const active = item.value === current;
      const inferred = active && source === 'computed';
      return `<button type="button" class="cubolt-lay-display__btn${active ? ' is-active' : ''}${
        inferred ? ' is-inferred' : ''
      }" data-lay-set="display" data-value="${item.value}" data-write="${item.value}" title="display: ${
        item.value
      }" aria-pressed="${active}">${item.icon}<span>${esc(item.label)}</span></button>`;
    }).join('');

    const isOther = !DISPLAY_ITEMS.some((item) => item.value === current);
    const others = isOther && !OTHER_DISPLAY.includes(current) ? [current, ...OTHER_DISPLAY] : OTHER_DISPLAY;
    const options = [
      `<option value=""${isOther ? '' : ' selected'}>Other…</option>`,
      ...others.map(
        (item) => `<option value="${esc(item)}"${isOther && item === current ? ' selected' : ''}>${esc(item)}</option>`,
      ),
    ].join('');

    return `<div class="cubolt-lay-section">
      <div class="cubolt-lay-row cubolt-lay-row--stack${api.hasValue('display') ? ' has-value' : ''}" data-prop-row="display">
        <div class="cubolt-lay-row__label">
          <span>Display</span><button type="button" class="gjs-sm-clear" data-lay-clear="display" title="Clear Display" aria-label="Clear Display">&times;</button>
          <select class="cubolt-lay-mini-select" data-lay-display-more aria-label="Other display value">${options}</select>
        </div>
        <div class="cubolt-lay-display" role="group" aria-label="Display">${buttons}</div>
      </div>
    </div>`;
  };

  const flexAxes = () => {
    const direction = read('flex-direction').value;
    return {
      column: direction.startsWith('column'),
      mainReverse: direction.endsWith('reverse'),
      crossReverse: read('flex-wrap').value === 'wrap-reverse',
    };
  };

  /* ------------------------------------------------------------------ *
   * Preview + 3x3 pad
   *
   * The preview is a tiny real flex / grid container, so what you see is what
   * the browser does. The nine dots on top are the pad: clicking one writes
   * justify + align so the items land in that spot (direction aware).
   * ------------------------------------------------------------------ */

  const FLEX_STOPS = ['flex-start', 'center', 'flex-end'];
  const GRID_STOPS = ['start', 'center', 'end'];
  const PAD_LABELS = [
    ['Top left', 'Top', 'Top right'],
    ['Left', 'Center', 'Right'],
    ['Bottom left', 'Bottom', 'Bottom right'],
  ];

  const flip = (index, reversed) => (reversed ? 2 - index : index);

  const DISTRIBUTED = ['space-between', 'space-around', 'space-evenly'];
  const STRETCH_PROPS = ['align-items', 'justify-items'];

  // An explicit space-* (justify) or stretch (align) already suits the centre
  // position, so the pad keeps it instead of replacing it with `center`.
  const suitsCentre = (prop) => {
    const { value, source } = read(prop);
    if (source === 'computed') return false;
    const current = canon(prop, value);
    return STRETCH_PROPS.includes(prop) ? current === 'stretch' : DISTRIBUTED.includes(current);
  };

  // The two properties a pad cell sets: [{ prop, index, value }].
  const padTargets = (kind, x, y) => {
    const stops = kind === 'grid' ? GRID_STOPS : FLEX_STOPS;
    const target = (prop, index) => ({ prop, index, value: stops[index] });

    if (kind === 'grid') return [target('justify-items', x), target('align-items', y)];

    const { column, mainReverse, crossReverse } = flexAxes();
    return [
      target('justify-content', flip(column ? y : x, mainReverse)),
      target('align-items', flip(column ? x : y, crossReverse)),
    ];
  };

  // Which stop (0 start, 1 centre, 2 end) a property currently sits on, or -1.
  const stopIndex = (prop) => {
    const index = FLEX_STOPS.indexOf(canon(prop, read(prop).value));
    if (index !== -1) return index;
    return suitsCentre(prop) ? 1 : -1;
  };

  // The cell the current values point at, or null.
  const padActive = (kind) => {
    if (kind === 'grid') {
      const x = stopIndex('justify-items');
      const y = stopIndex('align-items');
      return x === -1 || y === -1 ? null : { x, y };
    }

    const justify = stopIndex('justify-content');
    const align = stopIndex('align-items');
    if (justify === -1 || align === -1) return null;

    const { column, mainReverse, crossReverse } = flexAxes();
    return column
      ? { x: flip(align, crossReverse), y: flip(justify, mainReverse) }
      : { x: flip(justify, mainReverse), y: flip(align, crossReverse) };
  };

  const padMarkup = (kind) => {
    const active = padActive(kind);
    const cells = [];
    for (let y = 0; y < 3; y += 1) {
      for (let x = 0; x < 3; x += 1) {
        const on = active && active.x === x && active.y === y;
        cells.push(
          `<button type="button" class="cubolt-lay-pad__cell${on ? ' is-active' : ''}" data-lay-pad="${x},${y}" data-kind="${kind}" title="${
            PAD_LABELS[y][x]
          }" aria-label="${PAD_LABELS[y][x]}" aria-pressed="${Boolean(on)}"></button>`,
        );
      }
    }
    return `<div class="cubolt-lay-pad" role="group" aria-label="Alignment pad">${cells.join('')}</div>`;
  };

  const lengthOrDefault = (value, fallback) =>
    /^-?[\d.]+(px|em|rem|%|vw|vh|vmin|vmax|ch)?$/.test(value) ? value : fallback;

  const gapCss = () => {
    const gap = (prop) => lengthOrDefault(read(prop).value, '0px');
    return [`row-gap:clamp(2px,${gap('row-gap')},8px)`, `column-gap:clamp(2px,${gap('column-gap')},8px)`];
  };

  // Wrapping only shows when the box is a little tight, so it narrows slightly while wrap is on.
  const flexPreviewCss = () => {
    const { column } = flexAxes();
    const wrapValue = read('flex-wrap').value;
    const wrapped = wrapValue !== 'nowrap';

    // A lone nowrap line fills the whole box, which would stretch the items to
    // its full size. Letting the line size itself and centring it keeps stretch
    // subtle and in the middle, where the pad shows it.
    const stretchesLine = !wrapped && canon('align-items', read('align-items').value) === 'stretch';

    return [
      'display:flex',
      `flex-direction:${read('flex-direction').value}`,
      `flex-wrap:${stretchesLine ? 'wrap' : wrapValue}`,
      `justify-content:${read('justify-content').value}`,
      `align-items:${read('align-items').value}`,
      `align-content:${stretchesLine ? 'center' : read('align-content').value}`,
      ...gapCss(),
      wrapped ? (column ? 'height:64px' : 'width:98px') : '',
    ]
      .filter(Boolean)
      .join(';');
  };

  // "repeat(3, 1fr)" and "1fr 2fr 1fr" both mean three tracks.
  const trackCount = (value, fallback) => {
    if (/auto-(fit|fill)/.test(value)) return 3;
    const repeat = value.match(/repeat\(\s*(\d+)/);
    const count = repeat ? Number(repeat[1]) : splitTokens(value).length;
    return count ? Math.min(count, 4) : fallback;
  };

  const gridShape = () => ({
    columns: trackCount(api.getValue('grid-template-columns', ''), 2),
    rows: trackCount(api.getValue('grid-template-rows', ''), 2),
  });

  const gridPreviewCss = () => {
    const { columns, rows } = gridShape();
    return [
      'display:grid',
      `grid-template-columns:repeat(${columns},1fr)`,
      `grid-template-rows:repeat(${rows},1fr)`,
      `justify-items:${read('justify-items').value}`,
      `align-items:${read('align-items').value}`,
      ...gapCss(),
    ].join(';');
  };

  const previewBlock = (kind) => {
    const isGrid = kind === 'grid';
    const { column } = flexAxes();
    const { columns, rows } = gridShape();
    const itemCount = isGrid ? Math.min(columns * rows, 6) : 3;
    const classes = ['cubolt-lay-preview__box', isGrid ? 'is-grid' : '', !isGrid && column ? 'is-column' : '']
      .filter(Boolean)
      .join(' ');

    return `<div class="cubolt-lay-preview"><div class="${classes}" data-lay-preview="${kind}" style="${esc(
      isGrid ? gridPreviewCss() : flexPreviewCss(),
    )}">${'<i></i>'.repeat(itemCount)}${padMarkup(kind)}</div></div>`;
  };

  const syncPreview = () => {
    const box = panel.querySelector('[data-lay-preview]');
    if (!box) return;
    const isGrid = box.dataset.layPreview === 'grid';
    box.setAttribute('style', isGrid ? gridPreviewCss() : flexPreviewCss());
    box.classList.toggle('is-column', !isGrid && flexAxes().column);
  };

  /* ------------------------------------------------------------------ *
   * Flex + grid containers
   * ------------------------------------------------------------------ */

  const gapRow = () => {
    const rowGap = fieldValue('row-gap');
    const columnGap = fieldValue('column-gap');
    const split = gapSplit || rowGap !== columnGap;
    const units = ['px', 'em', 'rem', '%', 'vw', 'vh'];

    const link = `<button type="button" class="cubolt-lay-link${split ? '' : ' is-linked'}" data-lay-gap-link title="${
      split ? 'Link row and column gap' : 'Set row and column gap separately'
    }" aria-pressed="${!split}">${ICON.link}</button>`;

    // The linked field edits the `gap` shorthand, so it shows the shared value.
    const fields = split
      ? `<div class="cubolt-lay-gap__split">
          <label class="cubolt-lay-gap__cell" title="column-gap"><span>&harr;</span>${unitField('column-gap', units)}</label>
          <label class="cubolt-lay-gap__cell" title="row-gap"><span>&varr;</span>${unitField('row-gap', units)}</label>
        </div>`
      : `<div class="cubolt-lay-gap__single">${unitField('gap', units, '0', rowGap)}</div>`;

    return row('Gap', ['row-gap', 'column-gap'], `<div class="cubolt-lay-gap">${fields}${link}</div>`);
  };

  const flexBlock = () => {
    const { column } = flexAxes();
    const wraps = read('flex-wrap').value !== 'nowrap';
    return section([
      previewBlock('flex'),
      row('Direction', ['flex-direction'], buttonGroup('flex-direction', DIRECTION_ITEMS)),
      row('Wrap', ['flex-wrap'], buttonGroup('flex-wrap', WRAP_ITEMS)),
      row('Justify', ['justify-content'], buttonGroup('justify-content', JUSTIFY_ITEMS, { rotate: column ? 'cw' : '' })),
      row('Align', ['align-items'], buttonGroup('align-items', ALIGN_ITEMS, { rotate: column ? 'ccw' : '' })),
      wraps || api.hasValue('align-content') || fromShorthand('align-content')
        ? row('Content', ['align-content'], buttonGroup('align-content', CONTENT_ITEMS, { rotate: column ? 'ccw' : '' }))
        : '',
      gapRow(),
    ]);
  };

  const gridBlock = () => {
    const current = canon('grid-template-columns', api.getValue('grid-template-columns', ''));
    const chips = COLUMN_PRESETS.map((preset) => {
      const active = canon('grid-template-columns', preset.value) === current;
      return `<button type="button" class="cubolt-lay-btn cubolt-lay-btn--text${
        active ? ' is-active' : ''
      }" data-lay-set="grid-template-columns" data-value="${esc(preset.value)}" data-write="${esc(
        preset.value,
      )}" title="${esc(preset.value)}" aria-pressed="${active}">${esc(preset.label)}</button>`;
    }).join('');

    return section([
      previewBlock('grid'),
      row(
        'Columns',
        ['grid-template-columns'],
        `<div class="cubolt-lay-stack"><div class="cubolt-lay-btns cubolt-lay-btns--fill">${chips}</div>${textField(
          'grid-template-columns',
          'e.g. 1fr 2fr or repeat(3, 1fr)',
          api.getValue('grid-template-columns', ''),
        )}</div>`,
      ),
      row(
        'Rows',
        ['grid-template-rows'],
        textField('grid-template-rows', 'e.g. auto 1fr', api.getValue('grid-template-rows', '')),
      ),
      gapRow(),
      row('Align', ['align-items'], buttonGroup('align-items', GRID_ALIGN_ITEMS)),
      row('Justify', ['justify-items'], buttonGroup('justify-items', GRID_ALIGN_ITEMS, { rotate: 'cw' })),
    ]);
  };

  /* ------------------------------------------------------------------ *
   * Flex child
   * ------------------------------------------------------------------ */

  const SIZE_PRESETS = [
    { id: 'noshrink', label: "Don't shrink", values: ['0', '0', 'auto'] },
    { id: 'shrink', label: 'Shrink', values: ['0', '1', 'auto'] },
    { id: 'grow', label: 'Grow', values: ['1', '1', '0%'] },
  ];

  const isZeroLength = (value) => /^0+(\.0+)?(px|%|em|rem)?$/.test(value.trim());

  const sameBasis = (a, b) => (isZeroLength(a) ? isZeroLength(b) : a.toLowerCase() === b.toLowerCase());

  const activeSizePreset = () => {
    const grow = read('flex-grow');
    const shrink = read('flex-shrink');
    const basis = read('flex-basis');
    const preset = SIZE_PRESETS.find(
      ({ values }) =>
        Number.parseFloat(grow.value) === Number(values[0]) &&
        Number.parseFloat(shrink.value) === Number(values[1]) &&
        sameBasis(basis.value, values[2]),
    );
    const inferred = [grow, shrink, basis].every((item) => item.source === 'computed');
    return { id: preset?.id || '', inferred };
  };

  const sizeButtons = () => {
    const { id, inferred } = activeSizePreset();
    const buttons = SIZE_PRESETS.map(
      (preset) =>
        `<button type="button" class="cubolt-lay-btn cubolt-lay-btn--text${
          preset.id === id ? ' is-active' : ''
        }${preset.id === id && inferred ? ' is-inferred' : ''}" data-lay-size="${preset.id}" aria-pressed="${
          preset.id === id
        }">${esc(preset.label)}</button>`,
    ).join('');
    return `<div class="cubolt-lay-btns cubolt-lay-btns--fill" role="group" aria-label="Flex sizing">${buttons}</div>`;
  };

  const childBody = () =>
    section([
      row('Size', ['flex-grow', 'flex-shrink', 'flex-basis'], sizeButtons(), { stack: true }),
      row(
        'Custom',
        ['flex-grow', 'flex-shrink', 'flex-basis'],
        `<div class="cubolt-lay-trio">
          <label title="flex-grow"><span>Grow</span>${textField('flex-grow', '0', fieldValue('flex-grow'), 'inputmode="decimal"')}</label>
          <label title="flex-shrink"><span>Shrink</span>${textField('flex-shrink', '1', fieldValue('flex-shrink'), 'inputmode="decimal"')}</label>
          <label title="flex-basis"><span>Basis</span>${textField('flex-basis', 'auto', fieldValue('flex-basis'), 'data-default-unit="px"')}</label>
        </div>`,
      ),
      row('Align self', ['align-self'], buttonGroup('align-self', SELF_ITEMS)),
      row(
        'Order',
        ['order'],
        `<div class="cubolt-lay-order">${buttonGroup(
          'order',
          [
            { value: '-1', label: 'First', text: 'First' },
            { value: '9999', label: 'Last', text: 'Last' },
          ],
          { chip: false },
        )}${textField('order', '0', fieldValue('order'), 'inputmode="numeric"')}</div>`,
      ),
    ]);

  /* ------------------------------------------------------------------ *
   * Position
   * ------------------------------------------------------------------ */

  const insetCell = (prop, area) =>
    `<label class="cubolt-lay-inset__cell cubolt-lay-inset__cell--${area}" title="${prop}"><input data-style-input="${prop}" data-default-unit="px" value="${esc(
      fieldValue(prop),
    )}" placeholder="auto" spellcheck="false" aria-label="${prop}" /></label>`;

  const positionSelect = (position) => {
    const items = POSITION_VALUES.includes(position) ? POSITION_VALUES : [position, ...POSITION_VALUES];
    const options = items
      .map((item) => `<option value="${esc(item)}"${item === position ? ' selected' : ''}>${esc(item)}</option>`)
      .join('');
    return `<select data-style-input="position" aria-label="position">${options}</select>`;
  };

  // The centre box is the position type itself; the four fields around it are the offsets.
  const insetBox = (position) =>
    `<div class="cubolt-lay-inset${position === 'static' ? ' is-off' : ''}">
      ${insetCell('top', 'top')}${insetCell('left', 'left')}
      <div class="cubolt-lay-inset__box" data-pos="${esc(position)}">${positionSelect(position)}</div>
      ${insetCell('right', 'right')}${insetCell('bottom', 'bottom')}
    </div>`;

  const positionBody = () =>
    section([
      row(
        'Position',
        ['position', 'top', 'right', 'bottom', 'left'],
        insetBox(read('position').value),
        { stack: true },
      ),
      row('Z-index', ['z-index'], textField('z-index', 'auto', api.getValue('z-index', ''))),
    ]);

  /* ------------------------------------------------------------------ *
   * Overflow & flow
   * ------------------------------------------------------------------ */

  const flowBody = () =>
    section([
      row(
        'Overflow',
        ['overflow-x', 'overflow-y'],
        buttonGroup('overflow', OVERFLOW_ITEMS, { clear: ['overflow-x', 'overflow-y'] }),
        { stack: true },
      ),
      row('Visibility', ['visibility'], buttonGroup('visibility', VISIBILITY_ITEMS)),
      row('Float', ['float'], buttonGroup('float', FLOAT_ITEMS)),
      row('Clear', ['clear'], buttonGroup('clear', CLEAR_ITEMS)),
      row('Sizing', ['box-sizing'], buttonGroup('box-sizing', BOX_SIZING_ITEMS)),
      row('V-align', ['vertical-align'], selectField('vertical-align', VERTICAL_ALIGN_VALUES, read('vertical-align'))),
    ]);

  /* ------------------------------------------------------------------ *
   * Advanced
   * ------------------------------------------------------------------ */

  const advancedBody = () =>
    `<div class="cubolt-lay-section cubolt-lay-adv">${ADVANCED_PROPS.map(
      ([prop, placeholder]) =>
        `<label class="cubolt-lay-adv__row"><span>${esc(prop)}</span>${textField(
          prop,
          placeholder,
          api.getValue(prop, ''),
        )}</label>`,
    ).join('')}</div>`;

  /* ------------------------------------------------------------------ *
   * Sector
   * ------------------------------------------------------------------ */

  const renderLayout = () => {
    const display = read('display').value;
    const isFlex = /^(inline-)?flex$/.test(display);
    const isGrid = /^(inline-)?grid$/.test(display);

    return `<div class="cubolt-layout">
      ${displayBlock()}
      ${isFlex ? flexBlock() : ''}
      ${isGrid ? gridBlock() : ''}
      ${group('child', 'Flex child', childBody())}
      ${group('position', 'Position', positionBody())}
      ${group('flow', 'Overflow & flow', flowBody())}
      ${group('advanced', 'Advanced', advancedBody())}
    </div>`;
  };

  api.replaceSectors(['general', 'flex', 'flex-item'], {
    id: 'layout',
    label: 'Layout',
    render: renderLayout,
  });

  /* ------------------------------------------------------------------ *
   * Events (delegated on the persistent panel)
   * ------------------------------------------------------------------ */

  const clearProps = (props) => props.forEach((prop) => api.setStyle(prop, ''));

  // Clicking the active button clears it; clicking another one sets it.
  const setOrToggle = (prop, value) => {
    const { value: current, source } = readEffective(prop);
    const same = source !== 'computed' && canon(prop, current) === canon(prop, value);

    if (prop === 'overflow' && same) {
      clearProps(['overflow-x', 'overflow-y']);
      return;
    }
    api.setStyle(prop, same ? '' : value);
  };

  // Clicking the active cell clears what the pad set; any other cell sets it.
  // A kept space-* / stretch value is never touched by a centre click.
  const applyPad = (kind, x, y) => {
    const active = padActive(kind);
    const isActive = Boolean(active && active.x === x && active.y === y);

    padTargets(kind, x, y)
      .filter(({ prop, index }) => !(index === 1 && suitsCentre(prop)))
      .forEach(({ prop, value }) => api.setStyle(prop, isActive ? '' : value));
  };

  const applySizePreset = (id) => {
    const { id: current, inferred } = activeSizePreset();
    const props = ['flex-grow', 'flex-shrink', 'flex-basis'];
    if (id === current && !inferred) {
      clearProps(props);
      return;
    }
    const preset = SIZE_PRESETS.find((item) => item.id === id);
    props.forEach((prop, index) => api.setStyle(prop, preset.values[index]));
  };

  const toggleGapLink = () => {
    const rowGap = fieldValue('row-gap');
    const columnGap = fieldValue('column-gap');
    if (gapSplit || rowGap !== columnGap) {
      // Linking: both axes take the column value.
      gapSplit = false;
      const merged = columnGap || rowGap;
      if (merged) api.setStyle('gap', merged);
    } else {
      gapSplit = true;
    }
  };

  panel?.addEventListener('click', (event) => {
    const set = event.target.closest('[data-lay-set]');
    if (set) {
      setOrToggle(set.dataset.laySet, set.dataset.write || set.dataset.value);
      api.refresh();
      return;
    }

    const pad = event.target.closest('[data-lay-pad]');
    if (pad) {
      const [x, y] = pad.dataset.layPad.split(',').map(Number);
      applyPad(pad.dataset.kind, x, y);
      api.refresh();
      return;
    }

    const size = event.target.closest('[data-lay-size]');
    if (size) {
      applySizePreset(size.dataset.laySize);
      api.refresh();
      return;
    }

    const clear = event.target.closest('[data-lay-clear]');
    if (clear) {
      clearProps(clear.dataset.layClear.split(',').filter(Boolean));
      api.refresh();
      return;
    }

    const groupHead = event.target.closest('[data-lay-group]');
    if (groupHead) {
      const id = groupHead.dataset.layGroup;
      if (openGroups.has(id)) openGroups.delete(id);
      else openGroups.add(id);
      api.refresh();
      return;
    }

    if (event.target.closest('[data-lay-gap-link]')) {
      toggleGapLink();
      api.refresh();
      return;
    }

    // Steppers are committed by the core handler; just keep the preview in step.
    if (event.target.closest('[data-step-prop]')) syncPreview();
  });

  panel?.addEventListener('change', (event) => {
    const more = event.target.closest('[data-lay-display-more]');
    if (more) {
      if (more.value) api.setStyle('display', more.value);
      api.refresh();
      return;
    }

    // Unit selects are committed by the core handler.
    if (event.target.closest('[data-unit-for]')) syncPreview();
  });

  panel?.addEventListener('input', (event) => {
    if (!event.target.closest('.cubolt-layout')) return;

    // Selects change what the rest of the widget shows, so rebuild it.
    if (event.target.matches('select[data-style-input]')) {
      api.refresh();
      return;
    }

    // Text fields keep focus; only the preview needs to follow along.
    syncPreview();
  });
})();

export {};
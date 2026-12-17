// @ts-nocheck
/*
 * Feature: Webflow-style Typography section.
 *
 * Replaces the core Typography sector with:
 *
 *   Specimen        live sample text you can type into, that follows every
 *                   setting, with three drag handles (size, line height, letter
 *                   spacing)
 *   Quick styles    H1 to H6 in one row, then Body, Small and Eyebrow; Copy CSS and
 *                   Reset (clears every type property on the rule) sit underneath
 *   Format          Bold, Italic, Underline and Strikethrough side by side, with the
 *                   alignment buttons next to them. They combine freely and have the
 *                   usual shortcuts (Ctrl/Cmd + B, I, U, Shift + X for strikethrough,
 *                   Shift + L / E / R / J to align, Shift + > and < to change the size)
 *   Main rows       font and weight pickers, size / height, colour, then case and
 *                   the extras: overline, small caps, right-to-left
 *   More options    spacing, vertical align, columns, breaking, wrapping, truncate,
 *                   stroke, toggles
 *   Text shadows    a list with a drag pad for the offset
 *   Advanced        raw inputs for everything else
 *
 * Labels scrub: drag a label sideways to change its value, click it to reset.
 * Values are read the way the browser does (own declaration, then a shorthand
 * such as `font` or `text-decoration`, then the computed style), and editing a
 * longhand splits any shorthand that also sets it. See shared.js.
 *
 * Loaded by installRightPaneFeatures() after the editor is created. See
 * features/api.ts.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !api.replaceSectors || !shared) return;

  const { REM, round, toPx, esc, clamp, isNumber, splitTokens, splitList, splitValue, toHex, luminance, createStyleReader, unitField, trackDrag } = shared;

  const panel = document.querySelector('.design-panel');

  /* ------------------------------------------------------------------ *
   * Shorthands
   * ------------------------------------------------------------------ */

  const DECORATION_LINES = ['none', 'underline', 'overline', 'line-through', 'blink'];
  const DECORATION_STYLES = ['solid', 'double', 'dotted', 'dashed', 'wavy'];

  const SHORTHANDS = {
    font: ['font-style', 'font-weight', 'font-size', 'line-height', 'font-family'],
    'text-decoration': [
      'text-decoration-line',
      'text-decoration-style',
      'text-decoration-color',
      'text-decoration-thickness',
    ],
    columns: ['column-count', 'column-width'],
    '-webkit-text-stroke': ['-webkit-text-stroke-width', '-webkit-text-stroke-color'],
  };

  const isLength = (token) =>
    /^-?(?:\d+\.?\d*|\.\d+)(?:px|em|rem|%|vw|vh|ch|ex|pt)$|^0$|^(?:calc|clamp|min|max)\(/i.test(token);

  // A size needs a unit (or be 0), otherwise the weight 700 would look like a size.
  const FONT_SIZE = /^(?:-?(?:\d+\.?\d*|\.\d+)(?:px|em|rem|%|pt|vw|vh|ch|ex)|0|xx-small|x-small|small|medium|large|x-large|xx-large|smaller|larger|(?:calc|clamp|min|max)\(.*\))$/i;

  // "italic 700 16px/1.5 Arial, sans-serif" -> the pieces we have controls for.
  const parseFont = (value) => {
    const tokens = splitTokens(value);
    const sizeIndex = tokens.findIndex((token) => FONT_SIZE.test(token.split('/')[0]));
    if (sizeIndex === -1 || sizeIndex === tokens.length - 1) return null;

    const out = {};
    tokens.slice(0, sizeIndex).forEach((token) => {
      if (/^(italic|oblique)$/i.test(token)) out['font-style'] = token;
      if (/^(\d{3,4}|bold|bolder|lighter)$/i.test(token)) out['font-weight'] = token;
    });

    const [size, inlineLineHeight] = tokens[sizeIndex].split('/');
    out['font-size'] = size;
    let next = sizeIndex + 1;
    if (inlineLineHeight) {
      out['line-height'] = inlineLineHeight;
    } else if (tokens[next] === '/' && tokens[next + 1]) {
      out['line-height'] = tokens[next + 1];
      next += 2;
    }
    out['font-family'] = tokens.slice(next).join(' ');
    return out['font-family'] ? out : null;
  };

  const expandShorthand = (name, value) => {
    const tokens = splitTokens(value);
    if (!tokens.length) return null;

    if (name === 'font') return parseFont(value);

    if (name === 'text-decoration') {
      const lines = tokens.filter((token) => DECORATION_LINES.includes(token.toLowerCase()));
      const out = { 'text-decoration-line': lines.join(' ') || 'none' };
      tokens.forEach((token) => {
        const lower = token.toLowerCase();
        if (DECORATION_LINES.includes(lower)) return;
        if (DECORATION_STYLES.includes(lower)) out['text-decoration-style'] = lower;
        else if (lower === 'from-font' || lower === 'auto' || isLength(token)) out['text-decoration-thickness'] = token;
        else out['text-decoration-color'] = token;
      });
      return out;
    }

    if (name === 'columns') {
      const out = {};
      tokens.forEach((token) => {
        if (/^\d+$/.test(token)) out['column-count'] = token;
        else if (isLength(token)) out['column-width'] = token;
      });
      return Object.keys(out).length ? out : null;
    }

    if (name === '-webkit-text-stroke') {
      const out = {};
      tokens.forEach((token) => {
        if (isLength(token)) out['-webkit-text-stroke-width'] = token;
        else out['-webkit-text-stroke-color'] = token;
      });
      return out;
    }

    return null;
  };

  // Used when the browser gives no computed value (or in a test environment).
  const DEFAULTS = {
    'font-family': 'system-ui, sans-serif',
    'font-size': '16px',
    'font-weight': '400',
    'font-style': 'normal',
    'line-height': 'normal',
    'letter-spacing': 'normal',
    'word-spacing': 'normal',
    'text-indent': '0px',
    color: '#000000',
    'text-align': 'start',
    'text-transform': 'none',
    'text-decoration-line': 'none',
    'text-decoration-style': 'solid',
    'text-decoration-thickness': 'auto',
    'text-underline-offset': 'auto',
    'text-overflow': 'clip',
    'white-space': 'normal',
    'word-break': 'normal',
    'overflow-wrap': 'normal',
    hyphens: 'manual',
    'text-wrap': 'wrap',
    direction: 'ltr',
    'font-variant-caps': 'normal',
    'column-count': 'auto',
    'column-gap': 'normal',
    'text-shadow': 'none',
    '-webkit-text-stroke-width': '0px',
    'overflow-x': 'visible',
    'vertical-align': 'baseline',
  };

  const { read, fieldValue, withShorthands } = createStyleReader({
    shorthands: SHORTHANDS,
    expand: expandShorthand,
    defaults: DEFAULTS,
  });

  /* ------------------------------------------------------------------ *
   * Value helpers
   * ------------------------------------------------------------------ */

  const firstFamily = (stack) =>
    String(stack || '')
      .split(',')[0]
      .trim()
      .replace(/^['"]|['"]$/g, '');

  const normalizeWeight = (value) => {
    const text = String(value ?? '').trim().toLowerCase();
    if (text === 'normal') return '400';
    if (text === 'bold') return '700';
    return text;
  };

  // 600 and above reads as bold, so a Semi bold or Black weight still lights the B button.
  const isBold = (value) => Number(normalizeWeight(value)) >= 600;

  const canonAlign = (value) => {
    const text = String(value ?? '').toLowerCase();
    if (text === 'start') return 'left';
    if (text === 'end') return 'right';
    return text;
  };

  /* ------------------------------------------------------------------ *
   * Fonts, weights and quick styles
   * ------------------------------------------------------------------ */

  const FONT_GROUPS = [
    {
      title: 'System',
      fonts: [
        ['System UI', "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"],
        ['Segoe UI', "'Segoe UI', system-ui, sans-serif"],
      ],
    },
    {
      title: 'Sans serif',
      fonts: [
        ['Arial', 'Arial, Helvetica, sans-serif'],
        ['Helvetica', "'Helvetica Neue', Helvetica, Arial, sans-serif"],
        ['Verdana', 'Verdana, Geneva, sans-serif'],
        ['Tahoma', 'Tahoma, Geneva, sans-serif'],
        ['Trebuchet MS', "'Trebuchet MS', Helvetica, sans-serif"],
      ],
    },
    {
      title: 'Serif',
      fonts: [
        ['Georgia', 'Georgia, serif'],
        ['Times New Roman', "'Times New Roman', Times, serif"],
        ['Palatino', "'Palatino Linotype', Palatino, 'Book Antiqua', serif"],
        ['Garamond', "Garamond, 'Times New Roman', serif"],
      ],
    },
    {
      title: 'Monospace',
      fonts: [
        ['System mono', "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace"],
        ['Courier New', "'Courier New', Courier, monospace"],
        ['Consolas', "Consolas, 'Courier New', monospace"],
      ],
    },
    {
      title: 'Display',
      fonts: [
        ['Impact', "Impact, 'Arial Narrow Bold', sans-serif"],
        ['Brush Script', "'Brush Script MT', cursive"],
      ],
    },
    {
      title: 'Generic',
      fonts: [
        ['serif', 'serif'],
        ['sans-serif', 'sans-serif'],
        ['monospace', 'monospace'],
        ['cursive', 'cursive'],
      ],
    },
  ];

  const ALL_FONTS = FONT_GROUPS.flatMap((group) => group.fonts);

  const findFont = (stack) => {
    const first = firstFamily(stack).toLowerCase();
    return ALL_FONTS.find(([, value]) => firstFamily(value).toLowerCase() === first) || null;
  };

  const WEIGHTS = [
    ['100', 'Thin'],
    ['200', 'Extra light'],
    ['300', 'Light'],
    ['400', 'Regular'],
    ['500', 'Medium'],
    ['600', 'Semi bold'],
    ['700', 'Bold'],
    ['800', 'Extra bold'],
    ['900', 'Black'],
  ];

  // Each preset sets these five properties and clears any it does not mention.
  const PRESET_PROPS = ['font-size', 'line-height', 'font-weight', 'letter-spacing', 'text-transform'];

  const QUICK_STYLES = [
    { label: 'H1', values: { 'font-size': '48px', 'line-height': '1.1', 'font-weight': '700', 'letter-spacing': '-0.02em' } },
    { label: 'H2', values: { 'font-size': '36px', 'line-height': '1.15', 'font-weight': '700', 'letter-spacing': '-0.015em' } },
    { label: 'H3', values: { 'font-size': '28px', 'line-height': '1.2', 'font-weight': '600', 'letter-spacing': '-0.01em' } },
    { label: 'H4', values: { 'font-size': '22px', 'line-height': '1.3', 'font-weight': '600' } },
    { label: 'H5', values: { 'font-size': '18px', 'line-height': '1.35', 'font-weight': '600' } },
    { label: 'H6', values: { 'font-size': '16px', 'line-height': '1.4', 'font-weight': '600', 'letter-spacing': '0.01em' } },
    { label: 'Body', values: { 'font-size': '16px', 'line-height': '1.6', 'font-weight': '400' } },
    { label: 'Small', values: { 'font-size': '13px', 'line-height': '1.5', 'font-weight': '400' } },
    {
      label: 'Eyebrow',
      values: { 'font-size': '12px', 'line-height': '1.4', 'font-weight': '600', 'letter-spacing': '0.12em', 'text-transform': 'uppercase' },
    },
  ];

  const presetActive = (preset) =>
    PRESET_PROPS.every((prop) => {
      const current = api.hasValue(prop) ? api.getValue(prop, '') : '';
      const wanted = preset.values[prop] ?? '';
      return prop === 'font-weight'
        ? normalizeWeight(current) === normalizeWeight(wanted)
        : current.toLowerCase() === wanted.toLowerCase();
    });

  /* ------------------------------------------------------------------ *
   * Icons and glyphs
   * ------------------------------------------------------------------ */

  const icon = (body) =>
    `<svg class="ty-icon" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const CHEVRON =
    '<svg class="ty-chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><polyline points="2.5 4.5 6 8 9.5 4.5"/></svg>';

  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const MOD = MAC ? '⌘' : 'Ctrl+';
  const SHIFT = MAC ? '⇧' : 'Shift+';

  const ALIGN_ITEMS = [
    { value: 'left', label: `Align left (${MOD}${SHIFT}L)`, html: icon('<path d="M2 3.5h10M2 6.5h7M2 9.5h9M2 12.5h5"/>') },
    { value: 'center', label: `Align centre (${MOD}${SHIFT}E)`, html: icon('<path d="M2 3.5h10M3.5 6.5h7M2.5 9.5h9M4.5 12.5h5"/>') },
    { value: 'right', label: `Align right (${MOD}${SHIFT}R)`, html: icon('<path d="M2 3.5h10M5 6.5h7M3 9.5h9M7 12.5h5"/>') },
    { value: 'justify', label: `Justify (${MOD}${SHIFT}J)`, html: icon('<path d="M2 3.5h10M2 6.5h10M2 9.5h10M2 12.5h10"/>') },
  ];

  // Decoration, case and the style toggles have no "none" button: a button that is
  // not active means the default (no decoration, as typed, upright, left to right).
  const DECORATION_ITEMS = [
    { value: 'underline', label: `Underline (${MOD}U)`, html: '<span class="ty-glyph ty-glyph--underline">U</span>' },
    { value: 'line-through', label: `Strikethrough (${MOD}${SHIFT}X)`, html: '<span class="ty-glyph ty-glyph--strike">S</span>' },
    { value: 'overline', label: 'Overline', html: '<span class="ty-glyph ty-glyph--overline">O</span>' },
  ];
  const decorationItem = (value) => DECORATION_ITEMS.find((item) => item.value === value);

  const TRANSFORM_ITEMS = [
    { value: 'uppercase', label: 'UPPERCASE', html: '<span class="ty-glyph ty-glyph--small">AA</span>' },
    { value: 'capitalize', label: 'Capitalize', html: '<span class="ty-glyph ty-glyph--small">Aa</span>' },
    { value: 'lowercase', label: 'lowercase', html: '<span class="ty-glyph ty-glyph--small">aa</span>' },
  ];

  // Each toggle owns a different property, so a group of them is built button by button.
  const ITALIC_TOGGLE = {
    prop: 'font-style',
    value: 'italic',
    off: 'normal',
    label: `Italic (${MOD}I)`,
    html: '<span class="ty-glyph ty-glyph--serif ty-glyph--italic">I</span>',
  };

  const EXTRA_TOGGLES = [
    { prop: 'font-variant-caps', value: 'small-caps', off: 'normal', label: 'Small caps', html: '<span class="ty-glyph ty-glyph--smallcaps">Aa</span>' },
    { prop: 'direction', value: 'rtl', off: 'ltr', label: 'Right to left', html: '<span class="ty-glyph ty-glyph--small">RTL</span>' },
  ];

  // Chips that switch one property on and off.
  const TOGGLES = [
    { prop: '-webkit-font-smoothing', on: 'antialiased', label: 'Smooth', title: 'Antialiased font smoothing' },
    { prop: 'font-variant-numeric', on: 'tabular-nums', label: '1 2 3', title: 'Tabular numbers' },
    { prop: 'text-wrap', on: 'balance', label: 'Balance', title: 'Balance line lengths' },
    { prop: 'text-wrap', on: 'pretty', label: 'Pretty', title: 'Avoid short last lines' },
    { prop: 'font-variant-ligatures', on: 'none', label: 'No lig.', title: 'Turn ligatures off' },
    { prop: 'text-overflow', on: 'ellipsis', label: 'Ellipsis…', title: 'Truncate overflowing text with an ellipsis' },
  ];

  const SELECTS = {
    'word-break': ['normal', 'break-all', 'keep-all', 'break-word'],
    'overflow-wrap': ['normal', 'break-word', 'anywhere'],
    hyphens: ['manual', 'auto', 'none'],
    'white-space': ['normal', 'nowrap', 'pre', 'pre-wrap', 'pre-line', 'break-spaces'],
    'text-decoration-style': DECORATION_STYLES,
    'vertical-align': ['baseline', 'sub', 'super', 'top', 'middle', 'bottom', 'text-top', 'text-bottom'],
  };

  const ADVANCED_PROPS = [
    ['font', "italic 700 16px/1.5 Arial, sans-serif"],
    ['text-decoration', 'underline wavy red'],
    ['columns', '3 12rem'],
    ['-webkit-text-stroke', '1px #000'],
    ['font-stretch', '110%'],
    ['font-optical-sizing', 'auto'],
    ['font-size-adjust', '0.5'],
    ['font-feature-settings', "'liga' 0, 'ss01'"],
    ['font-variation-settings', "'wght' 450"],
    ['text-align-last', 'center'],
    ['text-justify', 'inter-word'],
    ['text-underline-position', 'under'],
    ['text-decoration-skip-ink', 'none'],
    ['text-emphasis', 'filled red'],
    ['text-orientation', 'upright'],
    ['text-rendering', 'optimizeLegibility'],
    ['line-break', 'anywhere'],
    ['tab-size', '4'],
    ['hanging-punctuation', 'first'],
    ['quotes', '"“" "”"'],
    ['-webkit-text-fill-color', 'transparent'],
    ['column-rule', '1px solid #888'],
  ];

  /* ------------------------------------------------------------------ *
   * View state (survives re-renders)
   * ------------------------------------------------------------------ */

  const SAMPLE = 'Build something people remember. Type sets the tone for every line.';

  let openPicker = null; // 'font' | 'weight' | null
  let sampleText = SAMPLE; // what the specimen shows; you can type over it
  let shadowIndex = 0;
  const openGroups = new Set(['shadows']);

  /* ------------------------------------------------------------------ *
   * Scrubbing: how far a pixel of dragging moves each value
   * ------------------------------------------------------------------ */

  // per: change per pixel dragged, by unit. dec: decimals to keep, by unit.
  const SCRUB = {
    'font-size': { unit: 'px', min: 1, max: 999, per: { px: 0.25, rem: 0.02, em: 0.02, '%': 0.5, vw: 0.04, vh: 0.04 }, dec: { px: 0 } },
    'line-height': { unit: '', min: 0, max: 99, per: { '': 0.01, px: 0.25, em: 0.01, rem: 0.01, '%': 1 }, dec: { '': 2, px: 0, '%': 0 } },
    'letter-spacing': { unit: 'px', min: -99, max: 99, per: { px: 0.05, em: 0.002, rem: 0.002 }, dec: { px: 2, em: 3, rem: 3 } },
    'word-spacing': { unit: 'px', min: -99, max: 99, per: { px: 0.1, em: 0.004, rem: 0.004 }, dec: { px: 1, em: 3, rem: 3 } },
    'text-indent': { unit: 'px', min: -999, max: 999, per: { px: 0.5, em: 0.02, rem: 0.02, '%': 0.2 }, dec: { px: 0, em: 2, rem: 2, '%': 1 } },
    'column-gap': { unit: 'px', min: 0, max: 200, per: { px: 0.5, em: 0.02, rem: 0.02 }, dec: { px: 0, em: 2, rem: 2 } },
    '-webkit-text-stroke-width': { unit: 'px', min: 0, max: 20, per: { px: 0.05 }, dec: { px: 2 } },
    'text-decoration-thickness': { unit: 'px', min: 0, max: 20, per: { px: 0.05, em: 0.005 }, dec: { px: 1, em: 3 } },
    'text-underline-offset': { unit: 'px', min: -20, max: 50, per: { px: 0.1, em: 0.005 }, dec: { px: 1, em: 3 } },
  };

  // Where a drag starts from: the current value, or a sensible number for
  // keywords such as `normal` and `auto`.
  const scrubStart = (prop) => {
    const spec = SCRUB[prop];
    const { value, source } = read(prop);
    const parsed = splitValue(value, spec.unit);

    if (prop === 'line-height' && source === 'computed') {
      const size = toPx(read('font-size').value, REM, 16);
      const px = toPx(value, size);
      return { number: px ? round(px / size, 2) : 1.2, unit: '' };
    }
    if (isNumber(parsed.number)) return { number: Number(parsed.number), unit: parsed.unit };
    return { number: prop === 'line-height' ? 1.2 : 0, unit: spec.unit };
  };

  const scrubValue = (prop, start, distance) => {
    const spec = SCRUB[prop];
    const per = spec.per[start.unit] ?? spec.per[spec.unit];
    const decimals = spec.dec[start.unit] ?? 2;
    return round(clamp(start.number + distance * per, spec.min, spec.max), decimals);
  };

  const setFieldNumber = (prop, number) => {
    const input = panel.querySelector(`[data-style-input="${prop}"]`);
    if (input) input.value = String(number);
  };

  // Shows the value next to a handle while it is dragged.
  const showBubble = (element, text) => {
    const bubble = element.querySelector('[data-ty-bubble]');
    if (bubble) bubble.textContent = text;
  };

  /* ------------------------------------------------------------------ *
   * Specimen
   * ------------------------------------------------------------------ */

  // Everything the specimen shows, worked out from the current values.
  const specimenModel = () => {
    const value = (prop) => read(prop).value;
    const size = toPx(value('font-size'), REM, REM);
    const shown = clamp(size, 12, 34);
    const ratio = shown / size;

    const lineHeightRaw = value('line-height');
    const lineHeightPx =
      !lineHeightRaw || lineHeightRaw === 'normal'
        ? size * 1.2
        : isNumber(lineHeightRaw)
          ? Number(lineHeightRaw) * size
          : toPx(lineHeightRaw, size, size * 1.2);
    const lineHeight = round(clamp(lineHeightPx * ratio, 8, 70), 2);

    // Pixel values shrink with the text so the proportions stay true.
    const scale = (text) =>
      String(text).replace(/(-?\d*\.?\d+)px/g, (_, number) => `${round(Number(number) * ratio, 2)}px`);

    const color = value('color');
    const light = (luminance(color) ?? 1) < 0.45;
    const truncates = value('text-overflow') === 'ellipsis';

    const declarations = [
      `font-family:${value('font-family')}`,
      `font-size:${round(shown, 2)}px`,
      `line-height:${lineHeight}px`,
      `font-weight:${value('font-weight')}`,
      `font-style:${value('font-style')}`,
      `color:${color}`,
      `letter-spacing:${scale(value('letter-spacing'))}`,
      `word-spacing:${scale(value('word-spacing'))}`,
      `text-indent:${scale(value('text-indent'))}`,
      `text-align:${value('text-align')}`,
      `text-transform:${value('text-transform')}`,
      `text-decoration-line:${value('text-decoration-line')}`,
      `text-decoration-style:${value('text-decoration-style')}`,
      `font-variant-caps:${value('font-variant-caps')}`,
      `direction:${value('direction')}`,
      `white-space:${value('white-space')}`,
      `word-break:${value('word-break')}`,
      `overflow-wrap:${value('overflow-wrap')}`,
      `hyphens:${value('hyphens')}`,
      `text-wrap:${value('text-wrap')}`,
    ];

    const optional = (prop, transform = (text) => text) => {
      const own = fieldValue(prop);
      if (own) declarations.push(`${prop}:${transform(own)}`);
    };
    optional('text-decoration-color');
    optional('text-decoration-thickness', scale);
    optional('text-underline-offset', scale);
    optional('text-shadow', (text) => (text === 'none' ? text : scale(text)));
    optional('-webkit-font-smoothing');
    optional('font-variant-numeric');
    optional('font-variant-ligatures');
    optional('font-stretch');
    optional('font-feature-settings');
    optional('font-variation-settings');

    if (toPx(value('-webkit-text-stroke-width'), size, 0) > 0) {
      const strokeColor = fieldValue('-webkit-text-stroke-color') || 'currentColor';
      declarations.push(`-webkit-text-stroke:${scale(value('-webkit-text-stroke-width'))} ${strokeColor}`);
    }
    if (value('column-count') !== 'auto') {
      declarations.push(`column-count:${value('column-count')}`, `column-gap:${scale(value('column-gap'))}`);
    }
    if (truncates) declarations.push('text-overflow:ellipsis', 'overflow:hidden');

    return { css: declarations.join(';'), light, capped: size !== shown };
  };

  const specimenMarkup = () => {
    const model = specimenModel();
    const handle = (prop, className, title) =>
      `<button type="button" class="ty-handle ${className}" data-ty-handle="${prop}" title="${title}" aria-label="${title}"><span class="ty-handle__bubble" data-ty-bubble></span></button>`;

    return `<div class="ty-specimen ${model.light ? 'is-light' : 'is-dark'}${model.capped ? ' is-capped' : ''}" data-ty-specimen>
      <div class="ty-specimen__viewport"><p class="ty-specimen__text" data-ty-text contenteditable="plaintext-only" spellcheck="false" role="textbox" aria-label="Preview text" title="Click to type your own text" style="${esc(
        model.css,
      )}">${esc(sampleText)}</p></div>
      ${handle('line-height', 'ty-handle--lh', 'Drag to change line height')}
      ${handle('letter-spacing', 'ty-handle--ls', 'Drag to change letter spacing')}
      ${handle('font-size', 'ty-handle--size', 'Drag to change font size')}
      <span class="ty-specimen__capped">Preview capped</span>
    </div>`;
  };

  const syncSpecimen = () => {
    const root = panel.querySelector('[data-ty-specimen]');
    if (!root) return;
    const model = specimenModel();
    root.querySelector('[data-ty-text]').setAttribute('style', model.css);
    root.classList.toggle('is-light', model.light);
    root.classList.toggle('is-dark', !model.light);
    root.classList.toggle('is-capped', model.capped);
  };

  // Label pills turn orange while their property has a value of its own.
  const syncLabels = () => {
    panel.querySelectorAll('[data-ty-sets]').forEach((label) => {
      const sets = label.dataset.tySets.split(',').some((prop) => api.hasValue(prop));
      label.classList.toggle('is-set', sets);
    });
  };

  /* ------------------------------------------------------------------ *
   * Small building blocks
   * ------------------------------------------------------------------ */

  // A label pill. scrub: drag to change the value; click always resets.
  const label = (text, props, { scrub = false } = {}) => {
    const sets = withShorthands(props);
    const set = sets.some((prop) => api.hasValue(prop));
    return `<span class="ty-label${set ? ' is-set' : ''}${scrub ? ' is-scrub' : ''}" data-ty-reset="${esc(
      props.join(','),
    )}" data-ty-sets="${esc(sets.join(','))}"${scrub ? ` data-ty-scrub="${esc(props[0])}"` : ''} title="${
      scrub ? 'Drag to change · click to reset' : 'Click to reset'
    }">${esc(text)}</span>`;
  };

  const row = (labelHtml, control, className = '') =>
    `<div class="ty-row ${className}"><div class="ty-row__label">${labelHtml}</div><div class="ty-row__field">${control}</div></div>`;

  const sub = (control, caption) =>
    `<div class="ty-sub"><div class="ty-sub__control">${control}</div><div class="ty-sub__caption">${caption}</div></div>`;

  // One button of a joined group. value is what the button turns on; off is what
  // switching it off means (when there is a default such as `none` or `normal`).
  const segButton = ({ prop, value, off = '', tokens = false, label: title, html }, active, inferred) =>
    `<button type="button" class="ty-seg__btn${active ? ' is-active' : ''}${inferred ? ' is-inferred' : ''}" data-ty-set="${esc(
      prop,
    )}" data-value="${esc(value)}" data-off="${esc(off)}" data-tokens="${tokens}" title="${esc(title)}" aria-label="${esc(
      title,
    )}" aria-pressed="${active}">${html}</button>`;

  // Shown under a group when the property holds a value none of its buttons stand for.
  const customChip = (prop, value) =>
    `<button type="button" class="ty-custom" data-ty-reset="${esc(prop)}" title="Custom value. Click to clear.">${esc(value)} ×</button>`;

  // Joined button group for one property. Click the active button to switch it
  // off, so the group needs no "none" button. tokens: the value is a list
  // (text-decoration-line), so several buttons can be on at once.
  const segment = (prop, items, { canon = (text) => String(text).toLowerCase(), off = '', tokens = false, className = '' } = {}) => {
    const { value, source } = read(prop);
    const current = canon(value);
    const words = tokens ? current.split(/\s+/).filter(Boolean) : [current];
    const known = (word) => word === off || items.some((item) => item.value === word);

    const buttons = items
      .map((item) =>
        segButton({ ...item, prop, off, tokens }, words.includes(item.value), words.includes(item.value) && source === 'computed'),
      )
      .join('');

    const custom = source !== 'computed' && value && !words.every(known) ? customChip(prop, value) : '';
    return `<div class="ty-seg-wrap"><div class="ty-seg ${className}" role="group" aria-label="${esc(prop)}">${buttons}</div>${custom}</div>`;
  };

  // A button for a property with a single on value (italic, small caps, right to left).
  const toggleButton = (toggle) => {
    const { value, source } = read(toggle.prop);
    const active = String(value).toLowerCase() === toggle.value;
    return segButton(toggle, active, active && source === 'computed');
  };

  // The decoration line is a list ("underline line-through"), so its buttons combine.
  const decorationButton = (item) => {
    const { value, source } = read('text-decoration-line');
    const active = String(value).toLowerCase().split(/\s+/).includes(item.value);
    return segButton({ ...item, prop: 'text-decoration-line', off: 'none', tokens: true }, active, active && source === 'computed');
  };

  // Bold is on from 600 up, so it is not a plain value match like the other buttons.
  const boldButton = () => {
    const { value, source } = read('font-weight');
    const active = isBold(value);
    const title = `Bold (${MOD}B)`;
    return `<button type=\"button\" class=\"ty-seg__btn${active ? ' is-active' : ''}${active && source === 'computed' ? ' is-inferred' : ''}\" data-ty-bold title=\"${title}\" aria-label=\"${title}\" aria-pressed=\"${active}\"><span class=\"ty-glyph ty-glyph--bold\">B</span></button>`;
  };

  const buttonGroup = (buttons, ariaLabel, className = '', after = '') =>
    `<div class=\"ty-seg-wrap\"><div class=\"ty-seg ${className}\" role=\"group\" aria-label=\"${esc(ariaLabel)}\">${buttons}</div>${after}</div>`;

  // Bold, italic, underline and strikethrough: the four everyone reaches for first.
  const formatSegment = () =>
    buttonGroup(
      [boldButton(), toggleButton(ITALIC_TOGGLE), decorationButton(decorationItem('underline')), decorationButton(decorationItem('line-through'))].join(''),
      'Bold, italic, underline, strikethrough',
      'ty-seg--toolbar',
    );

  // Overline, small caps and right to left.
  const extrasSegment = () => {
    const { value, source } = read('text-decoration-line');
    const words = String(value).toLowerCase().split(/\s+/).filter(Boolean);
    const unknown = source !== 'computed' && words.some((word) => word !== 'none' && !decorationItem(word));
    return buttonGroup(
      [decorationButton(decorationItem('overline')), ...EXTRA_TOGGLES.map(toggleButton)].join(''),
      'Overline, small caps, direction',
      '',
      unknown ? customChip('text-decoration-line', value) : '',
    );
  };

  const textInput = (prop, placeholder = '') =>
    `<div class="gjs-field"><input data-style-input="${esc(prop)}" value="${esc(
      api.hasValue(prop) ? api.getValue(prop, '') : '',
    )}" placeholder="${esc(placeholder)}" spellcheck="false" aria-label="${esc(prop)}" /></div>`;

  const selectInput = (prop) => {
    const values = SELECTS[prop];
    const { value } = read(prop);
    const items = values.includes(value) || !value ? values : [value, ...values];
    return `<div class="gjs-field gjs-field--select"><select data-style-input="${esc(prop)}" aria-label="${esc(prop)}">${items
      .map((item) => `<option value="${esc(item)}"${item === value ? ' selected' : ''}>${esc(item)}</option>`)
      .join('')}</select></div>`;
  };

  // Number + unit with the computed value as the placeholder. A computed value
  // like `normal` has no number to preview, so leave the field blank instead of
  // showing a clipped word in a half-width field.
  const numberField = (prop, units, step = 1) => {
    const current = read(prop);
    const computed = splitValue(current.value, '').number;
    const placeholder = current.source === 'computed' && isNumber(computed) ? computed : '';
    return unitField(prop, units, { placeholder, shown: fieldValue(prop), step });
  };

  // Same markup as the core colour field, so core handles typing and the swatch.
  const colorControl = (prop, placeholder = 'transparent') => {
    const own = fieldValue(prop);
    const effective = own || read(prop).value;
    return `<div class="cubolt-color">
      <div class="gjs-field"><input data-style-input="${esc(prop)}" data-color-text value="${esc(own)}" placeholder="${esc(
        read(prop).source === 'computed' ? effective : placeholder,
      )}" spellcheck="false" aria-label="${esc(prop)}" /></div>
      <label class="cubolt-color__swatch" style="--swatch: ${esc(effective || 'transparent')}" title="Pick a colour">
        <input type="color" data-style-color="${esc(prop)}" value="${toHex(effective)}" aria-label="Pick ${esc(prop)}" />
      </label>
    </div>`;
  };

  /* ------------------------------------------------------------------ *
   * Font and weight pickers
   * ------------------------------------------------------------------ */

  const pickerButton = (id, valueHtml, valueStyle = '') =>
    `<button type="button" class="ty-picker__btn" data-ty-picker="${id}" aria-expanded="${openPicker === id}" aria-haspopup="listbox">
      <span class="ty-picker__value" style="${esc(valueStyle)}">${valueHtml}</span>${CHEVRON}
    </button>`;

  const fontPicker = () => {
    const stack = read('font-family').value;
    const known = findFont(stack);
    const open = openPicker === 'font';

    const groups = FONT_GROUPS.map(
      (group) => `<div class="ty-picker__group" data-ty-group-title>
        <div class="ty-picker__heading">${esc(group.title)}</div>
        ${group.fonts
          .map(([name, value]) => {
            const selected = known && known[1] === value;
            return `<button type="button" class="ty-option${selected ? ' is-selected' : ''}" role="option" data-ty-option="font-family" data-value="${esc(
              value,
            )}" data-search="${esc(name.toLowerCase())}" aria-selected="${Boolean(selected)}" style="font-family:${esc(value)}"><span>${esc(
              name,
            )}</span>${selected ? '<span class="ty-option__tick">✓</span>' : ''}</button>`;
          })
          .join('')}
      </div>`,
    ).join('');

    const menu = open
      ? `<div class="ty-picker__menu" role="listbox">
          <input class="ty-picker__search" data-ty-search placeholder="Search fonts" spellcheck="false" aria-label="Search fonts" />
          <div class="ty-picker__list">${groups}<div class="ty-picker__empty" hidden>No match. Use a custom stack below.</div></div>
          <div class="ty-picker__custom">
            <input data-ty-custom="font-family" placeholder="Custom stack, e.g. 'Playfair Display', serif" spellcheck="false" aria-label="Custom font stack" />
            <button type="button" data-ty-apply="font-family">Use</button>
          </div>
        </div>`
      : '';

    return `<div class="ty-picker${open ? ' is-open' : ''}">${pickerButton(
      'font',
      esc(known ? known[0] : firstFamily(stack) || 'Choose a font'),
      `font-family:${stack}`,
    )}${menu}</div>`;
  };

  const weightPicker = () => {
    const weight = normalizeWeight(read('font-weight').value);
    const named = WEIGHTS.find(([value]) => value === weight);
    const family = read('font-family').value;
    const open = openPicker === 'weight';

    const options = WEIGHTS.map(([value, name]) => {
      const selected = value === weight;
      return `<button type="button" class="ty-option${selected ? ' is-selected' : ''}" role="option" data-ty-option="font-weight" data-value="${value}" aria-selected="${selected}" style="font-family:${esc(
        family,
      )};font-weight:${value}"><span>${value} · ${esc(name)}</span>${selected ? '<span class="ty-option__tick">✓</span>' : ''}</button>`;
    }).join('');

    const menu = open
      ? `<div class="ty-picker__menu" role="listbox">
          <div class="ty-picker__list">${options}</div>
          <div class="ty-picker__custom">
            <input data-ty-custom="font-weight" inputmode="numeric" placeholder="Custom, 1 to 1000" spellcheck="false" aria-label="Custom weight" />
            <button type="button" data-ty-apply="font-weight">Use</button>
          </div>
        </div>`
      : '';

    return `<div class="ty-picker${open ? ' is-open' : ''}">${pickerButton(
      'weight',
      esc(named ? `${named[0]} · ${named[1]}` : weight),
      `font-family:${family};font-weight:${weight}`,
    )}${menu}</div>`;
  };

  /* ------------------------------------------------------------------ *
   * Text shadows
   * ------------------------------------------------------------------ */

  const SHADOW_RANGE = 24; // px the pad covers in each direction
  const NEW_SHADOW = { x: 2, y: 2, blur: 4, color: 'rgba(0, 0, 0, 0.35)' };

  const parseShadows = () => {
    const text = fieldValue('text-shadow');
    if (!text || text === 'none') return [];

    const fontSize = toPx(read('font-size').value, REM, REM);
    return splitList(text).map((item) => {
      const lengths = [];
      const colorParts = [];
      splitTokens(item).forEach((token) => {
        if (isLength(token)) lengths.push(round(toPx(token, fontSize, 0), 2));
        else colorParts.push(token);
      });
      return { x: lengths[0] ?? 0, y: lengths[1] ?? 0, blur: lengths[2] ?? 0, color: colorParts.join(' ') || 'currentColor' };
    });
  };

  const serializeShadow = ({ x, y, blur, color }) => `${x}px ${y}px ${blur}px ${color}`;

  const writeShadows = (list) => api.setStyle('text-shadow', list.length ? list.map(serializeShadow).join(', ') : '');

  const shadowSummary = (shadow) => `${shadow.x}px ${shadow.y}px · blur ${shadow.blur}px`;

  const padPosition = (shadow) => {
    const percent = (value) => 50 + (clamp(value, -SHADOW_RANGE, SHADOW_RANGE) / SHADOW_RANGE) * 50;
    return `left:${percent(shadow.x)}%;top:${percent(shadow.y)}%`;
  };

  const shadowEditor = (shadow) => {
    const field = (name, caption) =>
      `<label class="ty-shadow-field"><span>${caption}</span><input data-ty-shadow="${name}" value="${esc(
        shadow[name],
      )}" inputmode="decimal" spellcheck="false" aria-label="Shadow ${name}" /></label>`;

    return `<div class="ty-shadow-editor">
      <div class="ty-pad" data-ty-pad title="Drag to set the offset · double-click to centre">
        <span class="ty-pad__axis ty-pad__axis--x"></span><span class="ty-pad__axis ty-pad__axis--y"></span>
        <span class="ty-pad__dot" data-ty-pad-dot style="${padPosition(shadow)}"></span>
      </div>
      <div class="ty-shadow-editor__fields">
        <div class="ty-shadow-editor__numbers">${field('x', 'X')}${field('y', 'Y')}${field('blur', 'Blur')}</div>
        <div class="cubolt-color">
          <div class="gjs-field"><input data-ty-shadow="color" value="${esc(shadow.color)}" spellcheck="false" aria-label="Shadow colour" /></div>
          <label class="cubolt-color__swatch" style="--swatch: ${esc(shadow.color)}" title="Pick a colour">
            <input type="color" data-ty-shadow-picker value="${toHex(shadow.color)}" aria-label="Pick shadow colour" />
          </label>
        </div>
      </div>
    </div>`;
  };

  const shadowsBody = () => {
    const list = parseShadows();
    shadowIndex = clamp(shadowIndex, 0, Math.max(list.length - 1, 0));

    if (!list.length) {
      return '<div class="ty-empty">No shadows yet. Use + to add one.</div>';
    }

    const rows = list
      .map(
        (shadow, index) => `<div class="ty-shadow${index === shadowIndex ? ' is-selected' : ''}" data-ty-shadow-select="${index}">
          <span class="ty-checker"><span style="background:${esc(shadow.color)}"></span></span>
          <span class="ty-shadow__text" data-ty-shadow-text="${index}">${esc(shadowSummary(shadow))}</span>
          <button type="button" class="ty-shadow__remove" data-ty-shadow-remove="${index}" aria-label="Remove shadow">&times;</button>
        </div>`,
      )
      .join('');

    return `<div class="ty-shadows">${rows}</div>${shadowEditor(list[shadowIndex])}`;
  };

  // Changes the selected shadow and updates what is on screen without
  // rebuilding the panel, so inputs keep focus while typing or dragging.
  const updateShadow = (changes) => {
    const list = parseShadows();
    if (!list[shadowIndex]) return;
    Object.assign(list[shadowIndex], changes);
    writeShadows(list);

    const shadow = list[shadowIndex];
    const dot = panel.querySelector('[data-ty-pad-dot]');
    if (dot) dot.setAttribute('style', padPosition(shadow));
    const text = panel.querySelector(`[data-ty-shadow-text="${shadowIndex}"]`);
    if (text) text.textContent = shadowSummary(shadow);
    const checker = panel.querySelector('.ty-shadow.is-selected .ty-checker span');
    if (checker) checker.style.background = shadow.color;
    syncSpecimen();
    syncLabels();
  };

  const startPadDrag = (event) => {
    const pad = event.target.closest('[data-ty-pad]');
    event.preventDefault();

    const place = (pointerEvent) => {
      const rect = pad.getBoundingClientRect();
      const toValue = (offset, size) => Math.round(((offset - size / 2) / (size / 2)) * SHADOW_RANGE);
      const x = clamp(toValue(pointerEvent.clientX - rect.left, rect.width), -SHADOW_RANGE, SHADOW_RANGE);
      const y = clamp(toValue(pointerEvent.clientY - rect.top, rect.height), -SHADOW_RANGE, SHADOW_RANGE);
      updateShadow({ x, y });
      panel.querySelector('[data-ty-shadow="x"]').value = String(x);
      panel.querySelector('[data-ty-shadow="y"]').value = String(y);
    };

    place(event);
    trackDrag(event, { cursor: 'grabbing', onMove: ({ event: moveEvent }) => place(moveEvent) });
  };

  /* ------------------------------------------------------------------ *
   * Sections
   * ------------------------------------------------------------------ */

  const group = (id, title, body, action = '') => {
    const open = openGroups.has(id);
    return `<div class="ty-group${open ? ' is-open' : ''}">
      <div class="ty-group__head">
        <button type="button" class="ty-group__toggle" data-ty-group="${id}" aria-expanded="${open}">
          <span class="ty-group__caret" aria-hidden="true"></span>${esc(title)}
        </button>${action}
      </div>
      ${open ? `<div class="ty-group__body">${body}</div>` : ''}
    </div>`;
  };

  // Headings get a row of their own (six equal buttons), the text styles another.
  const quickStyles = () => {
    const chip = (preset, index) => {
      const active = presetActive(preset);
      return `<button type=\"button\" class=\"ty-chip${active ? ' is-active' : ''}\" data-ty-preset=\"${index}\" aria-pressed=\"${active}\" title=\"${esc(
        `${preset.label}: ${preset.values['font-size']} / ${preset.values['line-height']} · ${preset.values['font-weight']}`,
      )}\">${esc(preset.label)}</button>`;
    };
    const row = (isHeading) =>
      QUICK_STYLES.map((preset, index) => (/^H\d$/.test(preset.label) === isHeading ? chip(preset, index) : ''))
        .join('');
    return `<div class=\"ty-quick\" role=\"group\" aria-label=\"Quick styles\">
      <div class=\"ty-quick__row ty-quick__row--headings\">${row(true)}</div>
      <div class=\"ty-quick__row ty-quick__row--text\">${row(false)}</div>
    </div>`;
  };

  // Every property this section can set, for Reset and Copy CSS.
  const TYPE_PROPS = [
    ...new Set([
      'font-family', 'font-size', 'line-height', 'font-weight', 'font-style', 'color', 'text-align', 'text-transform',
      'text-decoration-line', 'text-decoration-style', 'text-decoration-color', 'text-decoration-thickness',
      'text-underline-offset', 'letter-spacing', 'word-spacing', 'text-indent', 'vertical-align', 'font-variant-caps',
      'direction', 'column-count', 'column-gap', 'word-break', 'overflow-wrap', 'hyphens', 'white-space',
      '-webkit-text-stroke-width', '-webkit-text-stroke-color', 'text-shadow', 'text-overflow',
      ...TOGGLES.map((toggle) => toggle.prop),
      ...ADVANCED_PROPS.map(([prop]) => prop),
    ]),
  ];
  const setTypeProps = () => TYPE_PROPS.filter((prop) => api.hasValue(prop));

  const toolsRow = () => {
    const none = !setTypeProps().length;
    return `<div class=\"ty-tools\">
      <span class=\"ty-tools__hint\" title=\"${MOD}B bold · ${MOD}I italic · ${MOD}U underline · ${MOD}${SHIFT}X strikethrough · ${MOD}${SHIFT}L / E / R / J align · ${MOD}${SHIFT}&lt; &gt; size\">${MOD}B ${MOD}I ${MOD}U</span>
      <button type=\"button\" class=\"ty-tool\" data-ty-copy${none ? ' disabled' : ''} title=\"Copy these type styles as CSS\">Copy CSS</button>
      <button type=\"button\" class=\"ty-tool\" data-ty-clear${none ? ' disabled' : ''} title=\"Remove every type style set on this rule\">Reset</button>
    </div>`;
  };

  const pair = (left, right) =>
    `<div class="ty-row ty-row--pair">
      <div class="ty-row__label">${left.label}</div><div class="ty-row__field">${left.control}</div>
      <div class="ty-row__label ty-row__label--mid">${right.label}</div><div class="ty-row__field">${right.control}</div>
    </div>`;

  const decorationDetails = () => {
    if (read('text-decoration-line').value === 'none') return '';
    return `<div class="ty-details">
      <div class="ty-grid-2">
        ${sub(selectInput('text-decoration-style'), label('Style', ['text-decoration-style']))}
        ${sub(colorControl('text-decoration-color', 'currentColor'), label('Color', ['text-decoration-color']))}
        ${sub(numberField('text-decoration-thickness', ['px', 'em']), label('Thickness', ['text-decoration-thickness'], { scrub: true }))}
        ${sub(numberField('text-underline-offset', ['px', 'em']), label('Offset', ['text-underline-offset'], { scrub: true }))}
      </div>
    </div>`;
  };

  // Format and alignment share one row, like a toolbar.
  const formatRow = () =>
    `<div class=\"ty-grid-2 ty-format\">
      ${sub(formatSegment(), label('Format', ['font-weight', 'font-style', 'text-decoration-line']))}
      ${sub(segment('text-align', ALIGN_ITEMS, { canon: canonAlign, className: 'ty-seg--toolbar' }), label('Align', ['text-align']))}
    </div>`;

  const mainRows = () =>
    [
      formatRow(),
      row(label('Font', ['font-family']), fontPicker()),
      row(label('Weight', ['font-weight']), weightPicker()),
      pair(
        { label: label('Size', ['font-size'], { scrub: true }), control: numberField('font-size', ['px', 'rem', 'em', '%', 'vw']) },
        { label: label('Height', ['line-height'], { scrub: true }), control: numberField('line-height', ['', 'px', 'em', 'rem', '%'], 0.1) },
      ),
      row(label('Color', ['color']), colorControl('color', '#000')),
      `<div class="ty-grid-2">
        ${sub(segment('text-transform', TRANSFORM_ITEMS, { off: 'none' }), label('Case', ['text-transform']))}
        ${sub(extrasSegment(), label('Extras', ['font-variant-caps', 'direction']))}
      </div>`,
      decorationDetails(),
    ].join('');

  const truncateHint = () => {
    const { value, source } = read('text-overflow');
    if (source === 'computed' || value !== 'ellipsis') return '';
    const ready = ['hidden', 'clip'].includes(read('overflow-x').value) && read('white-space').value === 'nowrap';
    return ready
      ? ''
      : '<div class="ty-hint">Ellipsis needs <code>overflow: hidden</code> and <code>white-space: nowrap</code>. <button type="button" data-ty-fix>Add them</button></div>';
  };

  const toggleChips = () =>
    `<div class="ty-toggles" role="group" aria-label="Rendering options">${TOGGLES.map((toggle) => {
      const active = api.hasValue(toggle.prop) && api.getValue(toggle.prop, '') === toggle.on;
      return `<button type="button" class="ty-chip${active ? ' is-active' : ''}" data-ty-toggle="${toggle.prop}" data-on="${toggle.on}" aria-pressed="${active}" title="${esc(
        toggle.title,
      )}">${esc(toggle.label)}</button>`;
    }).join('')}</div>`;

  const moreBody = () =>
    [
      `<div class="ty-grid-3">
        ${sub(numberField('letter-spacing', ['px', 'em', 'rem'], 0.1), label('Letter', ['letter-spacing'], { scrub: true }))}
        ${sub(numberField('word-spacing', ['px', 'em', 'rem'], 0.1), label('Word', ['word-spacing'], { scrub: true }))}
        ${sub(numberField('text-indent', ['px', 'em', 'rem', '%']), label('Indent', ['text-indent'], { scrub: true }))}
      </div>`,
      `<div class="ty-grid-2">
        ${sub(textInput('column-count', 'auto'), label('Columns', ['column-count', 'column-width']))}
        ${sub(numberField('column-gap', ['px', 'em', 'rem']), label('Gap', ['column-gap'], { scrub: true }))}
      </div>`,
      `<div class="ty-grid-3">
        ${sub(selectInput('word-break'), label('Word', ['word-break']))}
        ${sub(selectInput('overflow-wrap'), label('Line', ['overflow-wrap']))}
        ${sub(selectInput('hyphens'), label('Hyphens', ['hyphens']))}
      </div>`,
      row(label('White space', ['white-space']), selectInput('white-space')),
      row(label('Vertical', ['vertical-align']), selectInput('vertical-align')),
      `<div class="ty-grid-2 ty-grid-2--stroke">
        ${sub(numberField('-webkit-text-stroke-width', ['px'], 0.5), label('Stroke', ['-webkit-text-stroke-width'], { scrub: true }))}
        ${sub(colorControl('-webkit-text-stroke-color', 'currentColor'), label('Color', ['-webkit-text-stroke-color']))}
      </div>`,
      toggleChips(),
      truncateHint(),
    ].join('');

  const advancedBody = () =>
    `<div class="ty-advanced">${ADVANCED_PROPS.map(
      ([prop, placeholder]) =>
        `<label class="ty-advanced__row"><span>${esc(prop)}</span>${textInput(prop, placeholder)}</label>`,
    ).join('')}</div>`;

  const addShadowButton =
    '<button type="button" class="ty-group__add" data-ty-shadow-add aria-label="Add text shadow" title="Add text shadow">+</button>';

  const renderTypography = () =>
    `<div class="ty">
      ${specimenMarkup()}
      ${quickStyles()}
      ${toolsRow()}
      <div class="ty-main">${mainRows()}</div>
      ${group('more', 'More type options', moreBody())}
      ${group('shadows', 'Text shadows', shadowsBody(), addShadowButton)}
      ${group('advanced', 'Advanced', advancedBody())}
    </div>`;

  api.replaceSectors(['typography'], { id: 'type', label: 'Typography', render: renderTypography });

  /* ------------------------------------------------------------------ *
   * Actions
   * ------------------------------------------------------------------ */

  const clearProps = (props) => props.forEach((prop) => api.setStyle(prop, ''));

  const render = () => {
    api.refresh();
    if (openPicker === 'font') panel.querySelector('[data-ty-search]')?.focus();
  };

  // Chips: clicking the active one clears it; clicking an inactive one sets it.
  const setOrToggle = (prop, value) => {
    const { value: current, source } = read(prop);
    const same = source !== 'computed' && String(current).toLowerCase() === value.toLowerCase();
    api.setStyle(prop, same ? '' : value);
  };

  // Switches a button's value off. Dropping our own declaration is enough unless
  // the style still comes from somewhere else (the cascade), and then the default
  // is written explicitly so the text really does lose it.
  const turnOff = (prop, off) => {
    api.setStyle(prop, '');
    const stillOn = off && read(prop).value.toLowerCase() !== off;
    if (stillOn && read(prop).source === 'computed') api.setStyle(prop, off);
  };

  // A segmented button: another value turns it on, the active one turns it off.
  const toggleSegment = (prop, value, { off = '', tokens = false }) => {
    const { value: current, source } = read(prop);
    const words = String(current).toLowerCase().split(/\s+/).filter((word) => word && word !== off);
    const active = tokens ? words.includes(value) : String(current).toLowerCase() === value;

    if (!active) {
      api.setStyle(prop, tokens ? [...words, value].join(' ') : value);
      return;
    }

    const rest = tokens ? words.filter((word) => word !== value) : [];
    if (rest.length) api.setStyle(prop, rest.join(' '));
    else if (source === 'computed') api.setStyle(prop, off || '');
    else turnOff(prop, off);
  };

  // Bold turns on as 700. Turning it off drops our weight and, if the text is still bold
  // because of a parent or another rule, writes 400 so it really does lose the bold.
  const toggleBold = () => {
    const { value } = read('font-weight');
    if (!isBold(value)) {
      api.setStyle('font-weight', '700');
      return;
    }
    api.setStyle('font-weight', '');
    if (isBold(read('font-weight').value)) api.setStyle('font-weight', '400');
  };

  const toggleItalic = () => toggleSegment('font-style', 'italic', { off: 'normal' });
  const toggleDecoration = (value) => toggleSegment('text-decoration-line', value, { off: 'none', tokens: true });

  // One pixel up or down. The size is written in px, whatever unit it was in.
  const stepSize = (delta) => {
    const size = toPx(read('font-size').value, REM, REM);
    api.setStyle('font-size', `${Math.max(1, round(size + delta, 2))}px`);
  };

  // Ctrl or Cmd + B, I, U, Shift + X and the rest: the same keys most editors use.
  const formatShortcut = (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
    const key = event.key.toLowerCase();
    if (!event.shiftKey && key === 'b') return toggleBold;
    if (!event.shiftKey && key === 'i') return toggleItalic;
    if (!event.shiftKey && key === 'u') return () => toggleDecoration('underline');
    if (event.shiftKey && key === 'x') return () => toggleDecoration('line-through');
    const align = event.shiftKey && { l: 'left', e: 'center', r: 'right', j: 'justify' }[key];
    if (align) return () => api.setStyle('text-align', align);
    if (event.shiftKey && (event.key === '>' || event.key === '.')) return () => stepSize(1);
    if (event.shiftKey && (event.key === '<' || event.key === ',')) return () => stepSize(-1);
    return null;
  };

  // Redraws the panel, then puts focus back on the button (or the preview text, with the
  // cursor where it was) so that keyboard use is not interrupted.
  const refreshKeepingFocus = () => {
    const active = document.activeElement;
    let key = null;
    if (active && panel.contains(active)) {
      if (active.matches('[data-ty-text]')) key = '[data-ty-text]';
      else if (active.matches('[data-ty-bold]')) key = '[data-ty-bold]';
      else if (active.matches('[data-ty-set]')) key = `[data-ty-set=\"${active.dataset.tySet}\"][data-value=\"${active.dataset.value}\"]`;
    }
    const caret = key === '[data-ty-text]' ? window.getSelection()?.anchorOffset ?? 0 : 0;

    api.refresh();

    const next = key && panel.querySelector(key);
    if (!next) return;
    next.focus();
    if (key === '[data-ty-text]' && next.firstChild) {
      const range = document.createRange();
      range.setStart(next.firstChild, Math.min(caret, next.firstChild.length));
      range.collapse(true);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  const applyPreset = (index) => {
    const preset = QUICK_STYLES[index];
    const active = presetActive(preset);
    PRESET_PROPS.forEach((prop) => api.setStyle(prop, active ? '' : (preset.values[prop] ?? '')));
  };

  const filterFonts = (query) => {
    const text = query.trim().toLowerCase();
    let anyVisible = false;
    panel.querySelectorAll('[data-ty-group-title]').forEach((group) => {
      let visible = 0;
      group.querySelectorAll('[data-ty-option]').forEach((option) => {
        const match = !text || option.dataset.search.includes(text);
        option.hidden = !match;
        if (match) visible += 1;
      });
      group.hidden = visible === 0;
      anyVisible = anyVisible || visible > 0;
    });
    const empty = panel.querySelector('.ty-picker__empty');
    if (empty) empty.hidden = anyVisible;
  };

  const applyCustom = (prop) => {
    const value = panel.querySelector(`[data-ty-custom="${prop}"]`)?.value.trim();
    if (!value) return;
    api.setStyle(prop, value);
    openPicker = null;
    render();
  };

  // Starts a drag-to-scrub on a label or a specimen handle.
  const startScrub = (event, prop, { axis, sign = 1, element = null, onClick = null }) => {
    event.preventDefault();
    const start = scrubStart(prop);
    let moved = false;

    element?.classList.add('is-dragging');
    trackDrag(event, {
      cursor: axis === 'x' ? 'ew-resize' : 'ns-resize',
      onMove: ({ dx, dy }) => {
        const travelled = axis === 'x' ? dx : dy;
        if (!moved && Math.abs(travelled) < 3) return;
        moved = true;

        const next = scrubValue(prop, start, travelled * sign);
        api.setStyle(prop, `${next}${start.unit}`);
        setFieldNumber(prop, next);
        syncSpecimen();
        syncLabels();
        if (element) showBubble(element, `${next}${start.unit}`);
      },
      onEnd: () => {
        element?.classList.remove('is-dragging');
        if (moved) api.refresh();
        else onClick?.();
      },
    });
  };

  const HANDLE_AXES = {
    'line-height': { axis: 'y', sign: 1 },
    'letter-spacing': { axis: 'x', sign: 1 },
    'font-size': { axis: 'y', sign: -1 },
  };

  /* ------------------------------------------------------------------ *
   * Events (delegated on the persistent panel)
   * ------------------------------------------------------------------ */

  panel?.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;

    const labelElement = event.target.closest('[data-ty-scrub]');
    if (labelElement) {
      const props = labelElement.dataset.tyReset.split(',');
      startScrub(event, labelElement.dataset.tyScrub, {
        axis: 'x',
        onClick: () => {
          clearProps(props);
          api.refresh();
        },
      });
      return;
    }

    const handle = event.target.closest('[data-ty-handle]');
    if (handle) {
      const prop = handle.dataset.tyHandle;
      startScrub(event, prop, { ...HANDLE_AXES[prop], element: handle });
      return;
    }

    if (event.target.closest('[data-ty-pad]')) startPadDrag(event);
  });

  // Clicking away closes an open picker. The menu is only removed from the page
  // (no re-render), so the click that closed it still reaches whatever was clicked.
  document.addEventListener('pointerdown', (event) => {
    if (!openPicker || event.target.closest('.ty-picker')) return;
    openPicker = null;
    panel.querySelectorAll('.ty-picker__menu').forEach((menu) => menu.remove());
    panel.querySelectorAll('.ty-picker').forEach((picker) => picker.classList.remove('is-open'));
    panel.querySelectorAll('[data-ty-picker]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  });

  panel?.addEventListener('click', (event) => {
    const target = event.target;

    if (target.closest('[data-ty-copy]')) {
      const css = setTypeProps().map((prop) => `${prop}: ${api.getValue(prop, '')};`).join('\n');
      navigator.clipboard?.writeText(css).then(
        () => api.toast?.('Type styles copied'),
        () => api.toast?.('Could not copy', true),
      );
      return;
    }

    if (target.closest('[data-ty-clear]')) {
      clearProps(setTypeProps());
      api.refresh();
      return;
    }

    if (target.closest('[data-ty-bold]')) {
      toggleBold();
      refreshKeepingFocus();
      return;
    }

    const set = target.closest('[data-ty-set]');
    if (set) {
      toggleSegment(set.dataset.tySet, set.dataset.value, {
        off: set.dataset.off,
        tokens: set.dataset.tokens === 'true',
      });
      refreshKeepingFocus();
      return;
    }

    const reset = target.closest('[data-ty-reset]');
    if (reset && !reset.hasAttribute('data-ty-scrub')) {
      clearProps(reset.dataset.tyReset.split(','));
      api.refresh();
      return;
    }

    const preset = target.closest('[data-ty-preset]');
    if (preset) {
      applyPreset(Number(preset.dataset.tyPreset));
      api.refresh();
      return;
    }

    const toggle = target.closest('[data-ty-toggle]');
    if (toggle) {
      setOrToggle(toggle.dataset.tyToggle, toggle.dataset.on);
      api.refresh();
      return;
    }

    const picker = target.closest('[data-ty-picker]');
    if (picker) {
      const id = picker.dataset.tyPicker;
      openPicker = openPicker === id ? null : id;
      render();
      return;
    }

    const option = target.closest('[data-ty-option]');
    if (option) {
      api.setStyle(option.dataset.tyOption, option.dataset.value);
      openPicker = null;
      render();
      return;
    }

    const apply = target.closest('[data-ty-apply]');
    if (apply) {
      applyCustom(apply.dataset.tyApply);
      return;
    }

    const groupToggle = target.closest('[data-ty-group]');
    if (groupToggle) {
      const id = groupToggle.dataset.tyGroup;
      if (openGroups.has(id)) openGroups.delete(id);
      else openGroups.add(id);
      api.refresh();
      return;
    }

    if (target.closest('[data-ty-shadow-add]')) {
      const list = parseShadows();
      list.push({ ...NEW_SHADOW });
      shadowIndex = list.length - 1;
      writeShadows(list);
      openGroups.add('shadows');
      api.refresh();
      return;
    }

    const removeShadow = target.closest('[data-ty-shadow-remove]');
    if (removeShadow) {
      const list = parseShadows();
      list.splice(Number(removeShadow.dataset.tyShadowRemove), 1);
      writeShadows(list);
      api.refresh();
      return;
    }

    const selectShadow = target.closest('[data-ty-shadow-select]');
    if (selectShadow) {
      shadowIndex = Number(selectShadow.dataset.tyShadowSelect);
      api.refresh();
      return;
    }

    if (target.closest('[data-ty-fix]')) {
      api.setStyle('overflow', 'hidden');
      api.setStyle('white-space', 'nowrap');
      api.refresh();
    }
  });

  panel?.addEventListener('dblclick', (event) => {
    if (event.target.closest('[data-ty-pad]')) {
      updateShadow({ x: 0, y: 0 });
      panel.querySelector('[data-ty-shadow="x"]').value = '0';
      panel.querySelector('[data-ty-shadow="y"]').value = '0';
    }
  });

  panel?.addEventListener('input', (event) => {
    const target = event.target;

    if (target.matches('[data-ty-search]')) {
      filterFonts(target.value);
      return;
    }

    // The preview text is yours to change; keep it across re-renders.
    if (target.matches('[data-ty-text]')) {
      sampleText = target.textContent;
      return;
    }

    const shadowField = target.closest('[data-ty-shadow]');
    if (shadowField) {
      const name = shadowField.dataset.tyShadow;
      const changes = name === 'color' ? { color: shadowField.value.trim() || 'currentColor' } : { [name]: Number.parseFloat(shadowField.value) || 0 };
      updateShadow(changes);
      if (name === 'color') {
        shadowField.closest('.cubolt-color').querySelector('.cubolt-color__swatch').style.setProperty('--swatch', changes.color);
      }
      return;
    }

    if (target.matches('[data-ty-shadow-picker]')) {
      updateShadow({ color: target.value });
      const colorBox = target.closest('.cubolt-color');
      colorBox.querySelector('[data-ty-shadow="color"]').value = target.value;
      colorBox.querySelector('.cubolt-color__swatch').style.setProperty('--swatch', target.value);
      return;
    }

    // Everything else is committed by the core handler first; follow along.
    if (target.closest('.ty')) {
      syncSpecimen();
      syncLabels();
    }
  });

  panel?.addEventListener('change', (event) => {
    if (!event.target.closest('.ty')) return;
    syncSpecimen();
    syncLabels();
  });

  // The preview is a single paragraph: no line breaks, and pasted text loses its formatting.
  panel?.addEventListener('paste', (event) => {
    if (!event.target.matches('[data-ty-text]')) return;
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain').replace(/\s+/g, ' ');
    document.execCommand('insertText', false, text);
  });

  panel?.addEventListener('keydown', (event) => {
    // The shortcuts work anywhere in the section except inside a form field, where they would clash.
    const shortcut = formatShortcut(event);
    if (shortcut && event.target.closest('.ty') && !event.target.matches('input, select, textarea')) {
      event.preventDefault();
      shortcut();
      refreshKeepingFocus();
      return;
    }

    if (event.target.matches('[data-ty-text]') && event.key === 'Enter') {
      event.preventDefault();
      return;
    }
    const custom = event.target.closest('[data-ty-custom]');
    if (custom && event.key === 'Enter') {
      event.preventDefault();
      applyCustom(custom.dataset.tyCustom);
    }
    if (event.key === 'Escape' && openPicker) {
      openPicker = null;
      render();
    }
  });
})();

export {};
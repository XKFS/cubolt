// @ts-nocheck
/*
 * Feature: Webflow-style Typography section.
 *
 * Replaces the core Typography sector with:
 *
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

  const { REM, round, toPx, esc, clamp, isNumber, splitTokens, splitList, splitValue, toHex, createStyleReader, unitField, trackDrag } = shared;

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
    'font-variant-ligatures': 'normal',
    'font-variant-numeric': 'normal',
    'font-optical-sizing': 'auto',
    'font-stretch': '100%',
    'font-synthesis': 'weight style small-caps',
    'column-count': 'auto',
    'column-gap': 'normal',
    '-webkit-text-stroke-width': '0px',
    'overflow-x': 'visible',
    'vertical-align': 'baseline',
    'writing-mode': 'horizontal-tb',
    'line-clamp': 'none',
    '-webkit-line-clamp': 'none',
    'paint-order': 'normal',
    '-webkit-background-clip': 'border-box',
    'background-clip': 'border-box',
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
      category: 'sans',
      meta: 'system',
      fonts: [
        ['System UI', "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"],
        ['Segoe UI', "'Segoe UI', system-ui, sans-serif"],
      ],
    },
    {
      title: 'Sans serif',
      category: 'sans',
      meta: 'local',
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
      category: 'serif',
      meta: 'local',
      fonts: [
        ['Georgia', 'Georgia, serif'],
        ['Times New Roman', "'Times New Roman', Times, serif"],
        ['Palatino', "'Palatino Linotype', Palatino, 'Book Antiqua', serif"],
        ['Garamond', "Garamond, 'Times New Roman', serif"],
      ],
    },
    {
      title: 'Monospace',
      category: 'mono',
      meta: 'local',
      fonts: [
        ['System mono', "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace"],
        ['Courier New', "'Courier New', Courier, monospace"],
        ['Consolas', "Consolas, 'Courier New', monospace"],
      ],
    },
    {
      title: 'Display',
      category: 'display',
      meta: 'local',
      fonts: [
        ['Impact', "Impact, 'Arial Narrow Bold', sans-serif"],
        ['Brush Script', "'Brush Script MT', cursive"],
      ],
    },
    {
      title: 'Generic',
      category: 'generic',
      meta: 'generic',
      fonts: [
        ['serif', 'serif'],
        ['sans-serif', 'sans-serif'],
        ['monospace', 'monospace'],
        ['cursive', 'cursive'],
      ],
    },
  ];

  const FONT_CATEGORIES = [
    { id: 'all', label: 'All' },
    { id: 'sans', label: 'Sans' },
    { id: 'serif', label: 'Serif' },
    { id: 'mono', label: 'Mono' },
    { id: 'mine', label: 'Mine' },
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
    `<svg class="ty-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const kitIcon = (body, cls = 'ty-icon') => icon(body).replace('class="ty-icon"', `class="${cls}"`);

  const CHEVRON = kitIcon('<path d="M6 4l4 4-4 4"/>', 'ty-icon ty-caret');
  const REFRESH = kitIcon('<path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3"/>');
  const SEARCH = kitIcon('<path d="M7 2.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM10.3 10.3l3.2 3.2"/>');
  const PLUS = kitIcon('<path d="M8 3v10M3 8h10"/>');

  // Writing-mode, wrapping and overflow diagrams from the UI kit cards.
  const viz = (body) => `<svg class="cb-viz" viewBox="0 0 24 16" aria-hidden="true">${body}</svg>`;

  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const MOD = MAC ? '⌘' : 'Ctrl+';
  const SHIFT = MAC ? '⇧' : 'Shift+';

  const ALIGN_ITEMS = [
    { value: 'left', label: `Align left (${MOD}${SHIFT}L)`, html: icon('<path d="M2 3.5h12M2 6.5h8M2 9.5h12M2 12.5h7"/>') },
    { value: 'center', label: `Align centre (${MOD}${SHIFT}E)`, html: icon('<path d="M2 3.5h12M4 6.5h8M2 9.5h12M5 12.5h6"/>') },
    { value: 'right', label: `Align right (${MOD}${SHIFT}R)`, html: icon('<path d="M2 3.5h12M6 6.5h8M2 9.5h12M7 12.5h7"/>') },
    { value: 'justify', label: `Justify (${MOD}${SHIFT}J)`, html: icon('<path d="M2 3.5h12M2 6.5h12M2 9.5h12M2 12.5h8"/>') },
  ];

  const WRAP_ITEMS = [
    {
      value: 'normal',
      label: 'Normal',
      html: viz('<rect class="f" x="3" y="3.5" width="18" height="2" rx="0.5"/><rect class="f" x="3" y="7.5" width="18" height="2" rx="0.5"/><rect class="f" x="3" y="11.5" width="11" height="2" rx="0.5"/>'),
    },
    {
      value: 'nowrap',
      label: 'No wrap',
      html: viz('<rect class="f" x="3" y="7" width="15" height="2" rx="0.5"/><line class="d" x1="18" y1="4" x2="18" y2="12"/><rect class="f d" x="19.5" y="7" width="3" height="2" rx="0.5"/>'),
    },
    {
      value: 'pre',
      label: 'Pre',
      html: viz('<rect class="f" x="3" y="3.5" width="12" height="2" rx="0.5"/><rect class="f" x="7" y="7.5" width="12" height="2" rx="0.5"/><rect class="f" x="3" y="11.5" width="9" height="2" rx="0.5"/>'),
    },
    {
      value: 'pre-wrap',
      label: 'Pre wrap',
      html: viz('<rect class="f" x="3" y="3.5" width="18" height="2" rx="0.5"/><rect class="f" x="7" y="7.5" width="14" height="2" rx="0.5"/><rect class="f" x="7" y="11.5" width="8" height="2" rx="0.5"/>'),
    },
    {
      value: 'balance',
      prop: 'text-wrap',
      off: 'wrap',
      label: 'Balance',
      html: viz('<rect class="f" x="5" y="4.5" width="14" height="2" rx="0.5"/><rect class="f" x="4" y="8" width="16" height="2" rx="0.5"/><rect class="f" x="6" y="11.5" width="12" height="2" rx="0.5"/>'),
    },
  ];

  const OVERFLOW_ITEMS = [
    {
      value: 'clip',
      label: 'Clip',
      html: viz('<rect class="f" x="3" y="7" width="15" height="2" rx="0.5"/><line x1="18.5" y1="4" x2="18.5" y2="12"/>'),
    },
    {
      value: 'ellipsis',
      label: 'Ellipsis',
      html: viz('<rect class="f" x="3" y="7" width="11" height="2" rx="0.5"/><path d="M16.5 8h.01M19 8h.01M21.5 8h.01" stroke-width="2"/>'),
    },
  ];

  const DIRECTION_ITEMS = [
    {
      value: 'ltr',
      label: 'Left to right',
      html: viz('<line x1="4" y1="8" x2="20" y2="8"/><path d="M16.5 5l3.5 3-3.5 3"/>'),
    },
    {
      value: 'rtl',
      label: 'Right to left',
      html: viz('<line x1="4" y1="8" x2="20" y2="8"/><path d="M7.5 5L4 8l3.5 3"/>'),
    },
  ];

  const HYPHEN_ITEMS = [
    { value: 'manual', label: 'Manual', html: 'Manual' },
    { value: 'auto', label: 'Auto', html: 'Auto' },
    { value: 'none', label: 'None', html: 'None' },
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
    { value: 'none', label: 'None', html: '<span class="ty-glyph">Aa</span>' },
    { value: 'uppercase', label: 'Uppercase', html: '<span class="ty-glyph">AA</span>' },
    { value: 'lowercase', label: 'Lowercase', html: '<span class="ty-glyph">aa</span>' },
    { value: 'capitalize', label: 'Capitalize', html: '<span class="ty-glyph">Ab</span>' },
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
    { prop: 'direction', value: 'rtl', off: 'ltr', label: 'Right to left', html: '<span class="ty-glyph ty-glyph--small">RTL</span>' },
  ];

  // Chips that switch one property on and off. OpenType features have their own
  // group below (checkboxes for ligatures, numerals, caps and stylistic sets).
  const TOGGLES = [
    { prop: '-webkit-font-smoothing', on: 'antialiased', label: 'Smooth', title: 'Antialiased font smoothing' },
    { prop: 'text-wrap', on: 'balance', label: 'Balance', title: 'Balance line lengths' },
    { prop: 'text-wrap', on: 'pretty', label: 'Pretty', title: 'Avoid short last lines' },
    { prop: 'text-overflow', on: 'ellipsis', label: 'Ellipsis…', title: 'Truncate overflowing text with an ellipsis' },
  ];

  const WRITING_ITEMS = [
    { value: 'horizontal-tb', label: 'Horizontal', html: '<span class="cb-wm ty-wm">Ab</span>' },
    { value: 'vertical-rl', label: 'Vertical, right to left', html: '<span class="cb-wm ty-wm ty-wm--rl">Ab</span>' },
    { value: 'vertical-lr', label: 'Vertical, left to right', html: '<span class="cb-wm ty-wm ty-wm--lr">Ab</span>' },
  ];

  const SELECTS = {
    'text-decoration-line': ['none', 'underline', 'overline', 'line-through'],
    'word-break': ['normal', 'break-all', 'keep-all', 'break-word'],
    'overflow-wrap': ['normal', 'break-word', 'anywhere'],
    hyphens: ['manual', 'auto', 'none'],
    'white-space': ['normal', 'nowrap', 'pre', 'pre-wrap', 'pre-line', 'break-spaces'],
    'text-decoration-style': DECORATION_STYLES,
    'vertical-align': ['baseline', 'sub', 'super', 'top', 'middle', 'bottom', 'text-top', 'text-bottom'],
    'writing-mode': ['horizontal-tb', 'vertical-rl', 'vertical-lr', 'sideways-rl', 'sideways-lr'],
    'paint-order': ['normal', 'fill stroke', 'stroke fill', 'fill stroke markers', 'stroke fill markers', 'markers stroke fill'],
    '-webkit-background-clip': ['border-box', 'padding-box', 'content-box', 'text'],
    'background-clip': ['border-box', 'padding-box', 'content-box', 'text'],
    'font-optical-sizing': ['auto', 'none'],
    'font-synthesis': ['none', 'weight style small-caps', 'weight style', 'weight', 'style'],
  };

  const ADVANCED_PROPS = [
    ['font', "italic 700 16px/1.5 Arial, sans-serif"],
    ['text-decoration', 'underline wavy red'],
    ['columns', '3 12rem'],
    ['-webkit-text-stroke', '1px #000'],
    ['text-stroke', '1px #000'],
    ['font-stretch', '110%'],
    ['font-optical-sizing', 'auto'],
    ['font-size-adjust', '0.5'],
    ['font-feature-settings', "'liga' 0, 'ss01'"],
    ['font-variation-settings', "'wght' 450, 'wdth' 100, 'slnt' -6"],
    ['font-variant', 'small-caps tabular-nums'],
    ['font-variant-ligatures', 'none'],
    ['font-variant-numeric', 'tabular-nums'],
    ['font-synthesis', 'none'],
    ['text-align-last', 'center'],
    ['text-justify', 'inter-word'],
    ['text-underline-position', 'under'],
    ['text-decoration-skip-ink', 'none'],
    ['text-emphasis', 'filled red'],
    ['text-orientation', 'upright'],
    ['text-rendering', 'optimizeLegibility'],
    ['line-break', 'anywhere'],
    ['line-clamp', '3'],
    ['-webkit-line-clamp', '3'],
    ['-webkit-box-orient', 'vertical'],
    ['tab-size', '4'],
    ['hanging-punctuation', 'first'],
    ['quotes', '"“" "”"'],
    ['-webkit-text-fill-color', 'transparent'],
    ['paint-order', 'stroke fill'],
    ['-webkit-background-clip', 'text'],
    ['background-clip', 'text'],
    ['column-rule', '1px solid #888'],
  ];

  /* ------------------------------------------------------------------ *
   * View state (survives re-renders)
   * ------------------------------------------------------------------ */

  let openPicker = null; // 'font' | 'weight' | null
  let fontCategory = 'all'; // source tab inside the font picker
  const openGroups = new Set(['type']);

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

  // A label: click to reset the property; scrub labels drag to change it.
  const label = (text, props, { scrub = false } = {}) => {
    const sets = withShorthands(props);
    const set = sets.some((prop) => api.hasValue(prop));
    return `<span class="cb-label ty-label${set ? ' is-set' : ''}${scrub ? ' is-scrub' : ''}" data-ty-reset="${esc(
      props.join(','),
    )}" data-ty-sets="${esc(sets.join(','))}"${scrub ? ` data-ty-scrub="${esc(props[0])}"` : ''} title="${
      scrub ? 'Drag to change · click to reset' : 'Click to reset'
    }">${esc(text)}</span>`;
  };

  const row = (labelHtml, control, className = '') =>
    `<div class="cb-row ty-row ${className}">${labelHtml}${control}</div>`;

  const stackRow = (labelHtml, control, className = '') =>
    `<div class="cb-row cb-row--stack ty-row ty-row--stack ${className}">${labelHtml}${control}</div>`;

  const cols2 = (...items) => `<div class="cb-cols-2 ty-cols-2">${items.join('')}</div>`;

  // One button of a joined group. value is what the button turns on; off is what
  // switching it off means (when there is a default such as `none` or `normal`).
  const segButton = (
    { prop, value, off = '', tokens = false, label: title, html },
    active,
    inferred,
    kind = 'tab',
  ) => {
    const base = kind === 'btn' ? 'cb-btn' : 'cb-tab';
    const vizCls = kind === 'tab' && /class="cb-viz"/.test(html || '') ? ' cb-tab--viz' : '';
    const state = kind === 'btn' ? `aria-pressed="${active}"` : `role="tab" aria-selected="${active}"`;
    return `<button type="button" class="${base}${vizCls} ty-seg__btn${active ? ' is-active' : ''}${inferred ? ' is-inferred' : ''}" data-ty-set="${esc(
      prop,
    )}" data-value="${esc(value)}" data-off="${esc(off)}" data-tokens="${tokens}" title="${esc(title)}" aria-label="${esc(
      title,
    )}" ${state}>${html}</button>`;
  };

  // Shown under a group when the property holds a value none of its buttons stand for.
  const customChip = (prop, value) =>
    `<button type="button" class="cb-chip ty-custom" data-ty-reset="${esc(prop)}" title="Custom value. Click to clear.">${esc(
      value,
    )} ×</button>`;

  // Joined button group for one property. Click the active button to switch it
  // off, so the group needs no "none" button. tokens: the value is a list
  // (text-decoration-line), so several buttons can be on at once.
  const segment = (
    prop,
    items,
    { canon = (text) => String(text).toLowerCase(), off = '', tokens = false, className = '', kind = 'tab' } = {},
  ) => {
    const { value, source } = read(prop);
    const current = canon(value);
    const words = tokens ? current.split(/\s+/).filter(Boolean) : [current];
    const known = (word) => word === off || items.some((item) => item.value === word);

    const buttons = items
      .map((item) => {
        const itemProp = item.prop || prop;
        const itemOff = item.off ?? off;
        const itemTokens = item.tokens ?? tokens;
        const snapshot = itemProp === prop ? { value, source } : read(itemProp);
        const currentWord = canon(snapshot.value);
        const itemWords = itemTokens ? currentWord.split(/\s+/).filter(Boolean) : [currentWord];
        const active = itemWords.includes(item.value);
        return segButton(
          { ...item, prop: itemProp, off: itemOff, tokens: itemTokens },
          active,
          active && snapshot.source === 'computed',
          kind,
        );
      })
      .join('');

    const custom = source !== 'computed' && value && !words.every(known) ? customChip(prop, value) : '';
    const classes = `cb-tabs cb-tabs--fill ty-tabs${kind === 'btn' ? ' ty-tabs--buttons' : ''}${className ? ` ${className}` : ''}`;
    return `<div class="ty-seg-wrap"><div class="${classes}" role="${kind === 'btn' ? 'group' : 'tablist'}" aria-label="${esc(
      prop,
    )}">${buttons}</div>${custom}</div>`;
  };

  // A button for a property with a single on value (italic, small caps, right to left).
  const toggleButton = (toggle) => {
    const { value, source } = read(toggle.prop);
    const active = String(value).toLowerCase() === toggle.value;
    return segButton(toggle, active, active && source === 'computed', 'btn');
  };

  // The decoration line is a list ("underline line-through"), so its buttons combine.
  const decorationButton = (item) => {
    const { value, source } = read('text-decoration-line');
    const active = String(value).toLowerCase().split(/\s+/).includes(item.value);
    return segButton({ ...item, prop: 'text-decoration-line', off: 'none', tokens: true }, active, active && source === 'computed', 'btn');
  };

  // Bold is on from 600 up, so it is not a plain value match like the other buttons.
  const boldButton = () => {
    const { value, source } = read('font-weight');
    const active = isBold(value);
    const title = `Bold (${MOD}B)`;
    return `<button type="button" class="cb-btn ty-seg__btn${active ? ' is-active' : ''}${active && source === 'computed' ? ' is-inferred' : ''}" data-ty-bold title="${title}" aria-label="${title}" aria-pressed="${active}"><span class="ty-glyph ty-glyph--bold">B</span></button>`;
  };

  const buttonGroup = (buttons, ariaLabel, className = '', after = '') =>
    `<div class="ty-seg-wrap"><div class="cb-tabs cb-tabs--fill ty-tabs ty-tabs--buttons${className ? ` ${className}` : ''}" role="group" aria-label="${esc(ariaLabel)}">${buttons}</div>${after}</div>`;

  // Bold, italic, underline, strikethrough and overline share one toolbar row.
  const formatSegment = () =>
    buttonGroup(
      [
        boldButton(),
        toggleButton(ITALIC_TOGGLE),
        decorationButton(decorationItem('underline')),
        decorationButton(decorationItem('line-through')),
        decorationButton(decorationItem('overline')),
      ].join(''),
      'Bold, italic, underline, strikethrough, overline',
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
    `<div class="gjs-field cubolt-field cb-field ty-field"><input data-style-input="${esc(prop)}" value="${esc(
      api.hasValue(prop) ? api.getValue(prop, '') : '',
    )}" placeholder="${esc(placeholder)}" spellcheck="false" aria-label="${esc(prop)}" /></div>`;

  const selectInput = (prop) => {
    const values = SELECTS[prop];
    const { value } = read(prop);
    const items = values.includes(value) || !value ? values : [value, ...values];
    return `<div class="gjs-field cubolt-field cb-field ty-select-field"><select class="cb-select" data-style-input="${esc(
      prop,
    )}" aria-label="${esc(prop)}">${items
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
    return `<div class="cubolt-color cb-field cb-color ty-color">
      <label class="cubolt-color__swatch cb-swatch" style="--swatch: ${esc(effective || 'transparent')}" title="Pick a colour">
        <input type="color" data-style-color="${esc(prop)}" value="${toHex(effective)}" aria-label="Pick ${esc(prop)}" />
      </label>
      <input data-style-input="${esc(prop)}" data-color-text value="${esc(own)}" placeholder="${esc(
        read(prop).source === 'computed' ? effective : placeholder,
      )}" spellcheck="false" aria-label="${esc(prop)}" />
    </div>`;
  };

  // A unitless number field such as line-clamp (the value is a plain count).
  const countField = (prop, placeholder = '') => {
    const current = read(prop);
    const own = fieldValue(prop);
    const computed = splitValue(current.value, '').number;
    const hint = placeholder || (current.source === 'computed' && isNumber(computed) ? computed : '');
    return `<div class="gjs-field cubolt-field cb-field ty-field"><input data-style-input="${esc(
      prop,
    )}" value="${esc(own)}" placeholder="${esc(hint)}" inputmode="numeric" spellcheck="false" aria-label="${esc(
      prop,
    )}" /></div>`;
  };

  const rangePercent = (value, min, max) =>
    round(clamp(((Number(value) - min) / (max - min)) * 100, 0, 100), 1);

  const syncRangeFill = (input) => {
    if (!input) return;
    const min = Number.parseFloat(input.min);
    const max = Number.parseFloat(input.max);
    const value = Number.parseFloat(input.value);
    if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(value)) return;
    input.style.setProperty('--p', `${rangePercent(value, min, max)}%`);
  };

  // A slider paired with its numeric field, like the variable axes in the kit.
  const rangeField = (prop, { min, max, step = 1, value, unit = '', label: title, digits = 0 }) => {
    const shown = round(clamp(Number(value), min, max), digits);
    const unitAttrs = unit ? ` data-default-unit="${esc(unit)}"` : '';
    return `<div class="cb-slider cubolt-range ty-range">
      <input class="cb-range" type="range" min="${min}" max="${max}" step="${step}" value="${shown}" style="--p:${rangePercent(
        shown,
        min,
        max,
      )}%" data-style-input="${esc(prop)}" data-range${unitAttrs} aria-label="${esc(title)}" />
      <div class="cb-field cb-field--sm ty-range-field"><input data-style-input="${esc(
        prop,
      )}" data-range-number${unitAttrs} value="${shown}" inputmode="decimal" spellcheck="false" aria-label="${esc(
        title,
      )}" />${unit ? `<span class="cb-affix">${esc(unit)}</span>` : ''}</div>
    </div>`;
  };

  const slantRangeField = (value) => {
    const shown = round(clamp(Number(value), -12, 0), 0);
    return `<div class="cb-slider cubolt-range ty-range">
      <input class="cb-range" type="range" min="-12" max="0" step="1" value="${shown}" style="--p:${rangePercent(
        shown,
        -12,
        0,
      )}%" data-ty-slant-range aria-label="Slant" />
      <div class="cb-field cb-field--sm ty-range-field"><input data-ty-slant-number value="${shown}" inputmode="decimal" spellcheck="false" aria-label="Slant" /><span class="cb-affix">°</span></div>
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
      (group) => `<div class="ty-picker__group" data-ty-group-title data-ty-cat="${esc(group.category)}">
        <div class="ty-picker__heading">${esc(group.title)}</div>
        ${group.fonts
          .map(([name, value]) => {
            const selected = known && known[1] === value;
            return `<button type="button" class="cb-font ty-option${selected ? ' is-selected' : ''}" role="option" data-ty-option="font-family" data-value="${esc(
              value,
            )}" data-search="${esc(`${name.toLowerCase()} ${group.meta}`)}" aria-selected="${Boolean(
              selected,
            )}"><b class="ty-option__aa" aria-hidden="true" style="font-family:${esc(value)}">Aa</b><span class="ty-option__name">${esc(
              name,
            )}</span><small class="ty-option__meta">${esc(group.meta)}</small>${
              selected ? '<span class="ty-option__tick">✓</span>' : ''
            }</button>`;
          })
          .join('')}
      </div>`,
    ).join('');

    const mineGroup = `<div class="ty-picker__group" data-ty-group-title data-ty-cat="mine">
      <div class="ty-picker__heading">Mine</div>
      ${
        stack
          ? `<button type="button" class="cb-font ty-option is-selected" role="option" data-ty-option="font-family" data-value="${esc(
              stack,
            )}" data-search="${esc(stack.toLowerCase())}" aria-selected="true"><b class="ty-option__aa" aria-hidden="true" style="font-family:${esc(
              stack,
            )}">Aa</b><span class="ty-option__name">Current stack</span><small class="ty-option__meta">custom</small><span class="ty-option__tick">✓</span></button>`
          : '<div class="ty-picker__note">Type a custom stack in the field below.</div>'
      }
    </div>`;

    const tabs = FONT_CATEGORIES.map(
      (category) =>
        `<button type="button" class="cb-tab cb-tab--sm${category.id === fontCategory ? ' is-active' : ''}" role="tab" aria-selected="${
          category.id === fontCategory
        }" data-ty-cat-tab="${category.id}">${esc(category.label)}</button>`,
    ).join('');

    const menu = open
      ? `<div class="cb-pop ty-picker__menu" role="listbox">
          <div class="cb-field cb-field--sm ty-picker__searchwrap"><span class="cb-affix cb-affix--pre" aria-hidden="true">${SEARCH}</span><input data-ty-search placeholder="Search fonts" spellcheck="false" aria-label="Search fonts" /></div>
          <div class="cb-tabs cb-tabs--fill ty-picker__tabs" role="tablist" aria-label="Font source">${tabs}</div>
          <div class="ty-picker__list">${groups}${mineGroup}<div class="ty-picker__empty" hidden>No match. Use a custom stack below.</div></div>
          <div class="ty-picker__custom">
            <input data-ty-custom="font-family" placeholder="Custom stack, e.g. 'Playfair Display', serif" spellcheck="false" aria-label="Custom font stack" />
            <button type="button" class="cb-btn cb-btn--sm" data-ty-apply="font-family">Use</button>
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
      return `<button type="button" class="ty-option ty-weight-option${selected ? ' is-selected' : ''}" role="option" data-ty-option="font-weight" data-value="${value}" aria-selected="${selected}" style="font-family:${esc(
        family,
      )};font-weight:${value}"><span>${value} ${esc(name)}</span>${selected ? '<span class="ty-option__tick">✓</span>' : ''}</button>`;
    }).join('');

    const menu = open
      ? `<div class="cb-pop ty-picker__menu" role="listbox">
          <div class="ty-picker__list">${options}</div>
          <div class="ty-picker__custom">
            <input data-ty-custom="font-weight" inputmode="numeric" placeholder="Custom, 1 to 1000" spellcheck="false" aria-label="Custom weight" />
            <button type="button" class="cb-btn cb-btn--sm" data-ty-apply="font-weight">Use</button>
          </div>
        </div>`
      : '';

    return `<div class="ty-picker${open ? ' is-open' : ''}">${pickerButton(
      'weight',
      esc(named ? `${named[0]} ${named[1]}` : weight),
      `font-family:${family};font-weight:${weight}`,
    )}${menu}</div>`;
  };

  /* ------------------------------------------------------------------ *
   * Variable axes and OpenType
   * ------------------------------------------------------------------ */

  const axisWeight = () => {
    const weight = normalizeWeight(read('font-weight').value);
    return isNumber(weight) ? clamp(Number(weight), 100, 900) : 400;
  };

  const axisWidth = () => {
    const number = Number.parseFloat(read('font-stretch').value);
    return Number.isFinite(number) ? clamp(number, 75, 125) : 100;
  };

  const axisSlant = () => {
    const raw = String(read('font-style').value || '').toLowerCase();
    if (raw.startsWith('oblique')) {
      const match = raw.match(/(-?\d+(?:\.\d+)?)deg/);
      return match ? clamp(-Math.abs(Number.parseFloat(match[1])), -12, 0) : -12;
    }
    return raw === 'italic' ? -12 : 0;
  };

  const featureHas = (tag) => {
    const raw = String(read('font-feature-settings').value || '');
    if (!raw || raw === 'normal') return false;
    return new RegExp(`['"]?${tag}['"]?\\s+(?!0(?:\\D|$))[\\w.]+`, 'i').test(raw);
  };

  const setFeature = (tag, on) => {
    const raw = fieldValue('font-feature-settings') || '';
    const entries = splitList(raw)
      .filter(Boolean)
      .filter((entry) => {
        const name = entry
          .trim()
          .split(/\s+/)[0]
          .replace(/^['"]|['"]$/g, '')
          .toLowerCase();
        return name !== tag.toLowerCase();
      });
    if (on) entries.push(`"${tag}" 1`);
    api.setStyle('font-feature-settings', entries.join(', '));
    if (!on && featureHas(tag)) api.setStyle('font-feature-settings', [...entries, `"${tag}" 0`].join(', '));
  };

  const setVariantToken = (prop, token, on) => {
    const { value } = read(prop);
    const words = String(value)
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word && word !== 'normal');
    const next = words.filter((word) => word !== token);
    if (on) next.push(token);
    api.setStyle(prop, next.join(' '));
    if (!on && !next.length) {
      const after = String(read(prop).value).toLowerCase().split(/\s+/);
      if (after.includes(token)) api.setStyle(prop, 'normal');
    }
  };

  const OPEN_TYPE = [
    {
      id: 'ligatures',
      label: 'Ligatures',
      checked: () => !/\b(?:none|no-common-ligatures)\b/i.test(String(read('font-variant-ligatures').value || 'normal')),
      apply: (on) => api.setStyle('font-variant-ligatures', on ? 'normal' : 'none'),
    },
    {
      id: 'tabular',
      label: 'Tabular numbers',
      checked: () => String(read('font-variant-numeric').value).toLowerCase().split(/\s+/).includes('tabular-nums'),
      apply: (on) => setVariantToken('font-variant-numeric', 'tabular-nums', on),
    },
    {
      id: 'small-caps',
      label: 'Small caps',
      checked: () => String(read('font-variant-caps').value).toLowerCase() === 'small-caps',
      apply: (on) => setVariantToken('font-variant-caps', 'small-caps', on),
    },
    {
      id: 'ss01',
      label: 'Stylistic set 1',
      checked: () => featureHas('ss01'),
      apply: (on) => setFeature('ss01', on),
    },
  ];

  const openTypeChecks = () =>
    `<div class="ty-checks" role="group" aria-label="OpenType">${OPEN_TYPE.map(
      (item) =>
        `<label class="cb-check ty-check"><input type="checkbox" data-ty-ot="${item.id}"${
          item.checked() ? ' checked' : ''
        } /><span>${esc(item.label)}</span></label>`,
    ).join('')}</div>`;

  const axesBody = () =>
    [
      stackRow(
        label('Weight', ['font-weight']),
        rangeField('font-weight', { min: 100, max: 900, step: 1, value: axisWeight(), label: 'Weight' }),
      ),
      stackRow(
        label('Width', ['font-stretch']),
        rangeField('font-stretch', { min: 75, max: 125, step: 1, value: axisWidth(), unit: '%', label: 'Width' }),
      ),
      stackRow(label('Slant', ['font-style']), slantRangeField(axisSlant())),
    ].join('');

  const openTypeBody = () => openTypeChecks();

  /* ------------------------------------------------------------------ *
   * Sections
   * ------------------------------------------------------------------ */

  const group = (id, title, body, resetProps = []) => {
    const open = openGroups.has(id);
    const reset = resetProps.length
      ? `<button type="button" class="cb-iconbtn ty-group__reset" data-ty-reset="${esc(
          resetProps.join(','),
        )}" title="Reset ${esc(title)}" aria-label="Reset ${esc(title)}">${REFRESH}</button>`
      : '';
    return `<section class="cb-group ty-group${open ? ' is-open' : ''}">
      <div class="cb-group__head">
        <button type="button" class="cb-group__toggle ty-group__toggle" data-ty-group="${id}" aria-expanded="${open}">
          ${CHEVRON}${esc(title)}
        </button>
        <div class="cb-group__tools">${reset}</div>
      </div>
      <div class="cb-group__body">${body}</div>
    </section>`;
  };

  // Headings get a row of their own (six equal buttons), the text styles another.
  const quickStyles = () => {
    const chip = (preset, index) => {
      const active = presetActive(preset);
      return `<button type="button" class="cb-tab cb-tab--sm ty-chip${active ? ' is-active' : ''}" data-ty-preset="${index}" aria-pressed="${active}" title="${esc(
        `${preset.label}: ${preset.values['font-size']} / ${preset.values['line-height']} · ${preset.values['font-weight']}`,
      )}">${esc(preset.label)}</button>`;
    };
    const row = (isHeading) =>
      QUICK_STYLES.map((preset, index) => (/^H\d$/.test(preset.label) === isHeading ? chip(preset, index) : ''))
        .join('');
    return `<div class="ty-quick" role="group" aria-label="Quick styles">
      <div class="cb-tabs cb-tabs--fill ty-quick__row ty-quick__row--headings">${row(true)}</div>
      <div class="cb-tabs cb-tabs--fill ty-quick__row ty-quick__row--text">${row(false)}</div>
    </div>`;
  };

  // Every property this section can set, for Reset and Copy CSS.
  const TYPE_PROPS = [
    ...new Set([
      'font-family', 'font-size', 'line-height', 'font-weight', 'font-style', 'color', 'text-align', 'text-transform',
      'text-decoration-line', 'text-decoration-style', 'text-decoration-color', 'text-decoration-thickness',
      'text-underline-offset', 'letter-spacing', 'word-spacing', 'text-indent', 'vertical-align', 'font-variant-caps',
      'direction', 'column-count', 'column-gap', 'word-break', 'overflow-wrap', 'hyphens', 'white-space',
      '-webkit-text-stroke-width', '-webkit-text-stroke-color', 'text-overflow',
      'writing-mode', 'line-clamp', '-webkit-line-clamp', 'font-stretch', 'font-synthesis', 'font-variant',
      'font-variant-ligatures', 'font-variant-numeric', 'font-feature-settings', 'font-optical-sizing',
      'font-variation-settings', 'paint-order', 'text-stroke', '-webkit-background-clip', 'background-clip',
      ...TOGGLES.map((toggle) => toggle.prop),
      ...ADVANCED_PROPS.map(([prop]) => prop),
    ]),
  ];
  const setTypeProps = () => TYPE_PROPS.filter((prop) => api.hasValue(prop));

  const toolsRow = () => {
    const none = !setTypeProps().length;
    return `<div class="ty-tools">
      <span class="ty-tools__hint" title="${MOD}B bold · ${MOD}I italic · ${MOD}U underline · ${MOD}${SHIFT}X strikethrough · ${MOD}${SHIFT}L / E / R / J align · ${MOD}${SHIFT}&lt; &gt; size">${MOD}B ${MOD}I ${MOD}U</span>
      <button type="button" class="cb-btn cb-btn--sm cb-btn--ghost ty-tool" data-ty-copy${none ? ' disabled' : ''} title="Copy these type styles as CSS">Copy CSS</button>
      <button type="button" class="cb-btn cb-btn--sm cb-btn--ghost ty-tool" data-ty-clear${none ? ' disabled' : ''} title="Remove every type style set on this rule">Reset</button>
    </div>`;
  };

  const typeBody = () =>
    [
      quickStyles(),
      row(label('Font', ['font-family']), fontPicker()),
      row(label('Weight', ['font-weight']), weightPicker()),
      cols2(
        stackRow(label('Size', ['font-size'], { scrub: true }), numberField('font-size', ['px', 'rem', 'em', '%', 'vw'])),
        stackRow(
          label('Line', ['line-height'], { scrub: true }),
          numberField('line-height', ['', 'px', 'em', 'rem', '%'], 0.1),
        ),
      ),
      cols2(
        stackRow(
          label('Tracking', ['letter-spacing'], { scrub: true }),
          numberField('letter-spacing', ['px', 'em', 'rem'], 0.1),
        ),
        stackRow(
          label('Word gap', ['word-spacing'], { scrub: true }),
          numberField('word-spacing', ['px', 'em', 'rem'], 0.1),
        ),
      ),
      row(label('Align', ['text-align']), segment('text-align', ALIGN_ITEMS, { canon: canonAlign })),
      row(
        label('Style', ['font-weight', 'font-style', 'text-decoration-line']),
        formatSegment(),
      ),
      row(label('Case', ['text-transform']), segment('text-transform', TRANSFORM_ITEMS, { off: 'none' })),
      row(label('Color', ['color']), colorControl('color', '#000')),
      toolsRow(),
    ].join('');

  const decorationBody = () =>
    [
      row(label('Line', ['text-decoration-line']), selectInput('text-decoration-line')),
      row(label('Style', ['text-decoration-style']), selectInput('text-decoration-style')),
      row(
        label('Thickness', ['text-decoration-thickness'], { scrub: true }),
        numberField('text-decoration-thickness', ['px', 'em', 'rem']),
      ),
      row(
        label('Offset', ['text-underline-offset'], { scrub: true }),
        numberField('text-underline-offset', ['px', 'em', 'rem']),
      ),
      row(
        label('Color', ['text-decoration-color']),
        colorControl('text-decoration-color', 'currentColor'),
      ),
    ].join('');

  const truncateHint = () => {
    const { value, source } = read('text-overflow');
    if (source === 'computed' || value !== 'ellipsis') return '';
    const ready = ['hidden', 'clip'].includes(read('overflow-x').value) && read('white-space').value === 'nowrap';
    return ready
      ? ''
      : '<div class="ty-hint">Ellipsis needs <code>overflow: hidden</code> and <code>white-space: nowrap</code>. <button type="button" data-ty-fix>Add them</button></div>';
  };

  const lineClampHint = () => {
    const clampValue = fieldValue('line-clamp');
    if (!clampValue || clampValue === 'none') return '';
    const display = read('display').value;
    const orient = read('-webkit-box-orient').value;
    const ready = display === '-webkit-box' && orient === 'vertical';
    return ready
      ? ''
      : '<div class="ty-hint">Line clamp needs <code>display: -webkit-box</code> and <code>-webkit-box-orient: vertical</code>. <button type="button" data-ty-clamp-fix>Add them</button></div>';
  };

  const toggleChips = () =>
    `<div class="ty-toggles" role="group" aria-label="Rendering options">${TOGGLES.map((toggle) => {
      const active = api.hasValue(toggle.prop) && api.getValue(toggle.prop, '') === toggle.on;
      return `<button type="button" class="cb-chip ty-chip-toggle${active ? ' is-active' : ''}" data-ty-toggle="${toggle.prop}" data-on="${toggle.on}" aria-pressed="${active}" title="${esc(
        toggle.title,
      )}">${esc(toggle.label)}</button>`;
    }).join('')}</div>`;

  const moreBody = () =>
    [
      stackRow(
        label('Wrap', ['white-space', 'text-wrap']),
        segment('white-space', WRAP_ITEMS, { off: 'normal' }),
      ),
      row(label('Break', ['overflow-wrap']), selectInput('overflow-wrap')),
      row(label('Overflow', ['text-overflow']), segment('text-overflow', OVERFLOW_ITEMS, { off: 'clip' })),
      row(
        label('Indent', ['text-indent'], { scrub: true }),
        numberField('text-indent', ['px', 'em', 'rem', '%']),
      ),
      row(label('Hyphens', ['hyphens']), segment('hyphens', HYPHEN_ITEMS, { off: 'manual' })),
      row(label('V-align', ['vertical-align']), selectInput('vertical-align')),
      row(label('Direction', ['direction']), segment('direction', DIRECTION_ITEMS, { off: 'ltr' })),
      row(label('Writing', ['writing-mode']), segment('writing-mode', WRITING_ITEMS, { off: 'horizontal-tb' })),
      row(label('Clamp', ['line-clamp', '-webkit-line-clamp']), countField('line-clamp', 'none')),
      lineClampHint(),
      row(label('Word break', ['word-break']), selectInput('word-break')),
      cols2(
        stackRow(label('Columns', ['column-count', 'column-width']), textInput('column-count', 'auto')),
        stackRow(label('Gap', ['column-gap'], { scrub: true }), numberField('column-gap', ['px', 'em', 'rem'])),
      ),
      cols2(
        stackRow(
          label('Stroke', ['-webkit-text-stroke-width'], { scrub: true }),
          numberField('-webkit-text-stroke-width', ['px'], 0.5),
        ),
        stackRow(
          label('Stroke color', ['-webkit-text-stroke-color']),
          colorControl('-webkit-text-stroke-color', 'currentColor'),
        ),
      ),
      cols2(
        stackRow(label('Paint order', ['paint-order']), selectInput('paint-order')),
        stackRow(
          label('Text fill', ['-webkit-text-fill-color']),
          colorControl('-webkit-text-fill-color', 'currentColor'),
        ),
      ),
      cols2(
        stackRow(label('WebKit clip', ['-webkit-background-clip']), selectInput('-webkit-background-clip')),
        stackRow(label('Clip', ['background-clip']), selectInput('background-clip')),
      ),
      toggleChips(),
      truncateHint(),
    ].join('');

  const advancedBody = () =>
    `<div class="ty-advanced">${ADVANCED_PROPS.map(
      ([prop, placeholder]) =>
        `<label class="ty-advanced__row"><span>${esc(prop)}</span>${textInput(prop, placeholder)}</label>`,
    ).join('')}</div>`;

  const TEXT_FLOW_PROPS = [
    'white-space',
    'text-wrap',
    'overflow-wrap',
    'text-overflow',
    'text-indent',
    'hyphens',
    'vertical-align',
    'direction',
    'writing-mode',
    'line-clamp',
    '-webkit-line-clamp',
    'word-break',
    'column-count',
    'column-width',
    'column-gap',
    'font-variant-numeric',
    '-webkit-text-stroke-width',
    '-webkit-text-stroke-color',
    '-webkit-text-fill-color',
    'paint-order',
    '-webkit-background-clip',
    'background-clip',
    ...TOGGLES.map((toggle) => toggle.prop),
  ];
  const DECORATION_PROPS = [
    'text-decoration-line',
    'text-decoration-style',
    'text-decoration-color',
    'text-decoration-thickness',
    'text-underline-offset',
  ];
  const AXES_PROPS = ['font-weight', 'font-stretch', 'font-style', 'font-variation-settings', 'font-synthesis'];
  const OPENTYPE_PROPS = [
    'font-variant-ligatures',
    'font-variant-numeric',
    'font-variant-caps',
    'font-feature-settings',
  ];

  const ALL_TYPE_PROPS = [
    ...new Set([...TYPE_PROPS, ...TEXT_FLOW_PROPS, ...DECORATION_PROPS, ...AXES_PROPS, ...OPENTYPE_PROPS]),
  ];

  // One panel: everything lives inside the Typography group, and the
  // sub-sections stay collapsible individually. Collapsing Typography hides
  // the whole inspector.
  const renderTypography = () => {
    const open = openGroups.has('type');
    return `<div class="ty">
      <section class="cb-group ty-group ty-group--root${open ? ' is-open' : ''}">
        <div class="cb-group__head">
          <button type="button" class="cb-group__toggle ty-group__toggle" data-ty-group="type" aria-expanded="${open}">
            ${CHEVRON}Typography
          </button>
          <div class="cb-group__tools">
            <button type="button" class="cb-iconbtn ty-group__reset" data-ty-reset="${esc(
              ALL_TYPE_PROPS.join(','),
            )}" title="Reset typography" aria-label="Reset typography">${REFRESH}</button>
          </div>
        </div>
        <div class="cb-group__body">
          <div class="ty-type-main">${typeBody()}</div>
          <div class="ty-subs">
            ${group('more', 'Text flow', moreBody(), [...new Set(TEXT_FLOW_PROPS)])}
            ${group('decoration', 'Decoration', decorationBody(), DECORATION_PROPS)}
            ${group('axes', 'Variable axes', axesBody(), AXES_PROPS)}
            ${group('opentype', 'OpenType', openTypeBody(), OPENTYPE_PROPS)}
            ${group('advanced', 'Advanced', advancedBody(), [])}
          </div>
        </div>
      </section>
    </div>`;
  };

  api.replaceSectors(['typography'], { id: 'type', label: 'Typography', render: renderTypography });

  /* ------------------------------------------------------------------ *
   * Actions
   * ------------------------------------------------------------------ */

  const clearProps = (props) => props.forEach((prop) => api.setStyle(prop, ''));

  const render = () => {
    api.refresh();
    if (openPicker === 'font') {
      filterFonts('');
      panel.querySelector('[data-ty-search]')?.focus();
    }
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

  // Redraws the panel, then puts focus back on the button so that keyboard use
  // is not interrupted.
  const refreshKeepingFocus = () => {
    const active = document.activeElement;
    let key = null;
    if (active && panel.contains(active)) {
      if (active.matches('[data-ty-bold]')) key = '[data-ty-bold]';
      else if (active.matches('[data-ty-set]')) key = `[data-ty-set=\"${active.dataset.tySet}\"][data-value=\"${active.dataset.value}\"]`;
    }

    api.refresh();

    const next = key && panel.querySelector(key);
    if (!next) return;
    next.focus();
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
      // A search looks across every source; tabs narrow the unfiltered list.
      const inCategory =
        Boolean(text) || fontCategory === 'all' || group.dataset.tyCat === fontCategory;
      let visible = 0;
      group.querySelectorAll('[data-ty-option]').forEach((option) => {
        const match = !text || option.dataset.search.includes(text);
        option.hidden = !match;
        if (match) visible += 1;
      });
      const note = group.querySelector('.ty-picker__note');
      const noteShown = Boolean(note) && !text;
      if (note) note.hidden = !noteShown;
      const shown = visible + (noteShown ? 1 : 0);
      group.hidden = !inCategory || shown === 0;
      if (!group.hidden) anyVisible = true;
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

  // Starts a drag-to-scrub on a label.
  const startScrub = (event, prop, { axis, sign = 1, onClick = null }) => {
    event.preventDefault();
    const start = scrubStart(prop);
    let moved = false;

    trackDrag(event, {
      cursor: axis === 'x' ? 'ew-resize' : 'ns-resize',
      onMove: ({ dx, dy }) => {
        const travelled = axis === 'x' ? dx : dy;
        if (!moved && Math.abs(travelled) < 3) return;
        moved = true;

        const next = scrubValue(prop, start, travelled * sign);
        api.setStyle(prop, `${next}${start.unit}`);
        setFieldNumber(prop, next);
        syncLabels();
      },
      onEnd: () => {
        if (moved) api.refresh();
        else onClick?.();
      },
    });
  };

  // Slant writes an oblique angle (0 clears it back to normal). Value is -12..0
  // like the OpenType `slnt` axis; CSS wants a positive angle for a right slant.
  const setSlantValue = (value, live) => {
    const opts = live ? { avoidStore: true } : {};
    if (value >= 0) {
      api.setStyle('font-style', '', opts);
      if (read('font-style').value.toLowerCase() !== 'normal') api.setStyle('font-style', 'normal', opts);
    } else {
      api.setStyle('font-style', `oblique ${Math.abs(value)}deg`, opts);
    }
    syncLabels();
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

    const fontTab = target.closest('[data-ty-cat-tab]');
    if (fontTab) {
      fontCategory = fontTab.dataset.tyCatTab;
      panel.querySelectorAll('[data-ty-cat-tab]').forEach((tab) =>
        tab.setAttribute('aria-selected', String(tab === fontTab)),
      );
      panel.querySelectorAll('[data-ty-cat-tab]').forEach((tab) => tab.classList.toggle('is-active', tab === fontTab));
      const search = panel.querySelector('[data-ty-search]');
      if (search) search.value = '';
      filterFonts('');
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

    if (target.closest('[data-ty-fix]')) {
      api.setStyle('overflow', 'hidden');
      api.setStyle('white-space', 'nowrap');
      api.refresh();
      return;
    }

    if (target.closest('[data-ty-clamp-fix]')) {
      api.setStyle('display', '-webkit-box');
      api.setStyle('-webkit-box-orient', 'vertical');
      api.setStyle('overflow', 'hidden');
      api.refresh();
    }
  });

  panel?.addEventListener('input', (event) => {
    const target = event.target;

    if (target.matches('[data-ty-search]')) {
      filterFonts(target.value);
      return;
    }

    const slant = target.closest('[data-ty-slant-range], [data-ty-slant-number]');
    if (slant) {
      const raw = Number.parseFloat(slant.value);
      if (!Number.isFinite(raw)) return;
      const value = clamp(Math.round(raw), -12, 0);
      const wrap = slant.closest('.cubolt-range');
      const range = wrap.querySelector('[data-ty-slant-range]');
      const number = wrap.querySelector('[data-ty-slant-number]');
      if (range && range !== slant) range.value = String(value);
      if (number && number !== slant) number.value = String(value);
      syncRangeFill(range);
      setSlantValue(value, true);
      return;
    }

    if (target.matches('[data-style-input="line-clamp"]')) {
      api.setStyle('-webkit-line-clamp', target.value.trim(), { avoidStore: true });
    }

    if (target.matches('[data-range]')) {
      syncRangeFill(target);
    }

    // Scrubbing a paired number bypasses the core commit helper, so keep the
    // slider thumb in step here.
    if (target.matches('[data-range-number]')) {
      const wrap = target.closest('.cubolt-range');
      const range = wrap?.querySelector('[data-range]');
      const numeric = Number.parseFloat(target.value);
      if (range && Number.isFinite(numeric)) {
        range.value = String(clamp(numeric, Number(range.min), Number(range.max)));
        syncRangeFill(range);
      }
    }

    // Everything else is committed by the core handler first; follow along.
    if (target.closest('.ty')) {
      syncLabels();
    }
  });

  // Capture phase: GrapesJS property views stop propagation of `change`, so a
  // bubble listener here would never see it. Capture also runs after the core
  // interaction handler (bound earlier), which commits plain style fields first.
  panel?.addEventListener(
    'change',
    (event) => {
      const target = event.target;
      if (!target.closest('.ty')) return;

      const openType = target.closest('[data-ty-ot]');
      if (openType) {
        const item = OPEN_TYPE.find((entry) => entry.id === openType.dataset.tyOt);
        if (item) item.apply(openType.checked);
      }

      const slant = target.closest('[data-ty-slant-range], [data-ty-slant-number]');
      if (slant) {
        const raw = Number.parseFloat(slant.value);
        if (Number.isFinite(raw)) {
          const wrap = slant.closest('.cubolt-range');
          const range = wrap?.querySelector('[data-ty-slant-range]');
          syncRangeFill(range);
          setSlantValue(clamp(Math.round(raw), -12, 0), false);
        }
      }

      if (target.matches('[data-range]')) syncRangeFill(target);
      if (target.matches('[data-range-number]')) {
        const wrap = target.closest('.cubolt-range');
        const range = wrap?.querySelector('[data-range]');
        if (range) syncRangeFill(range);
      }

      if (target.matches('[data-style-input="line-clamp"]')) {
        api.setStyle('-webkit-line-clamp', target.value.trim());
      }

      syncLabels();
    },
    true,
  );

  panel?.addEventListener('keydown', (event) => {
    // The shortcuts work anywhere in the section except inside a form field, where they would clash.
    const shortcut = formatShortcut(event);
    if (shortcut && event.target.closest('.ty') && !event.target.matches('input, select, textarea')) {
      event.preventDefault();
      shortcut();
      refreshKeepingFocus();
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